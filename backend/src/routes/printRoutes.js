import express from 'express';
import db from '../database/dbStore.js';
import { requireAuth } from '../middleware/auth.js';
import {
  buildEscPosReceiptBuffer,
  buildReceiptData,
  buildTestReceiptData,
  encodeMonochromeBitmapToEscPosRaster,
  renderPrintableReceiptHtml,
  renderStandalonePrintHtml,
} from '../printing/receiptBuilder.js';
import {
  acquirePrintLock,
  createPrintJobRecord,
  detectWindowsPrinters,
  getRecentPrintJobs,
  isVirtualPrinterName,
  releasePrintLock,
  sendRawBytesToWindowsPrinter,
  updatePrintJobStatus,
  verifySelectedPrinterStatus,
} from '../printing/printerService.js';

const router = express.Router();

// GET /api/print/printers — Detect installed Windows printers & USB thermal hardware status
router.get('/printers', requireAuth, async (req, res) => {
  const detection = await detectWindowsPrinters([]);
  const s = db.data.app_settings || {};
  return res.json({
    success: true,
    ...detection,
    selected_printer: s.printer_name || detection.recommended_printer || '',
    settings: s,
  });
});

// GET /api/print/jobs — Recent print job audit history (without exposing customer phone PII)
router.get('/jobs', requireAuth, (req, res) => {
  const jobs = getRecentPrintJobs(req.query?.limit || 40);
  return res.json({ success: true, count: jobs.length, jobs });
});

// PUT /api/print/jobs/:jobId/status — Report actual spooler/Electron completion or failure
router.put('/jobs/:jobId/status', requireAuth, (req, res) => {
  const { status, message } = req.body || {};
  const allowed = ['SUBMITTED_TO_PRINTER', 'PRINTED_CONFIRMED', 'STATUS_UNKNOWN', 'OFFLINE', 'OUT_OF_PAPER', 'CANCELLED', 'FAILED', 'BROWSER_PREVIEW'];
  const cleanStatus = allowed.includes(status) ? status : 'STATUS_UNKNOWN';
  const job = updatePrintJobStatus(req.params.jobId, cleanStatus, message || '');
  if (!job) return res.status(404).json({ success: false, error: 'Print job not found' });
  return res.json({ success: true, job });
});

// POST /api/print/receipt/:orderId — Prepare & optionally dispatch a single non-duplicate receipt job
router.post('/receipt/:orderId', requireAuth, async (req, res) => {
  const orderId = Number(req.params.orderId);
  const order = db.getOrderById(orderId);
  if (!order) return res.status(404).json({ success: false, error: 'Order not found' });

  const {
    is_reprint = false,
    client_request_id = '',
    dispatch_raw_backend = false,
    raster_rgba_base64 = '',
    raster_width_px = 0,
    raster_height_px = 0,
    language_mode,
  } = req.body || {};

  const lock = acquirePrintLock(orderId, String(client_request_id || ''));
  if (!lock.ok) {
    return res.status(409).json({
      success: false,
      code: lock.duplicate ? 'DUPLICATE_REQUEST' : 'PRINT_IN_PROGRESS',
      error: lock.duplicate
        ? 'Duplicate print request ignored to prevent printing twice.'
        : 'A print job for this order is already being submitted. Wait 2 seconds before reprinting.',
      existing_job: lock.existingJob || null,
    });
  }

  try {
    const settings = db.data.app_settings || {};
    const cashier = db.findUserById(order.cashier_id);
    const sWithLang = language_mode ? { ...settings, receipt_language_mode: language_mode } : settings;
    const printMethod = ['windows_driver', 'escpos_raw', 'escpos_raster'].includes(settings.print_method)
      ? settings.print_method
      : 'windows_driver';
    const targetPrinter = String(settings.printer_name || '').trim();

    const job = createPrintJobRecord({
      orderId: order.id,
      invoiceNumber: order.invoice_number,
      printerName: targetPrinter,
      method: printMethod,
      isReprint: Boolean(is_reprint),
      isTest: false,
      status: 'CREATED',
      message: is_reprint ? 'Prepared duplicate copy receipt' : 'Prepared original customer receipt',
      copies: Number(settings.printer_copies) || 1,
      userId: req.user?.id || null,
      clientRequestId: String(client_request_id || ''),
    });

    const receiptDto = buildReceiptData(order, sWithLang, {
      cashierName: cashier ? cashier.full_name : 'Staff',
      products: db.data.products,
      isReprint: Boolean(is_reprint),
      printJobId: job.print_job_id,
    });
    const html = renderPrintableReceiptHtml(receiptDto, sWithLang);
    const standaloneHtml = renderStandalonePrintHtml(receiptDto, sWithLang);

    // Optional direct Windows backend RAW/Raster spooler dispatch when explicitly requested
    // (used for browser mode when user configured an online physical ESC/POS thermal printer)
    if (dispatch_raw_backend && printMethod !== 'windows_driver') {
      const check = await verifySelectedPrinterStatus(targetPrinter);
      if (!check.ok) {
        updatePrintJobStatus(job.print_job_id, check.status, check.message);
        return res.status(400).json({
          success: false,
          status: check.status,
          error: check.message,
          job,
          receipt: receiptDto,
        });
      }
      if (isVirtualPrinterName(check.printer.name, check.printer.driverName)) {
        const msg = `"${check.printer.name}" is a virtual PDF printer and does not support RAW ESC/POS bytes. Use Windows Driver / PDF mode.`;
        updatePrintJobStatus(job.print_job_id, 'FAILED', msg);
        return res.status(400).json({ success: false, status: 'FAILED', error: msg, job, receipt: receiptDto });
      }

      let rawBuf;
      if (printMethod === 'escpos_raster' && raster_rgba_base64 && Number(raster_width_px) > 0 && Number(raster_height_px) > 0) {
        const pxBuf = Buffer.from(String(raster_rgba_base64), 'base64');
        rawBuf = encodeMonochromeBitmapToEscPosRaster(pxBuf, Number(raster_width_px), Number(raster_height_px), sWithLang);
      } else {
        rawBuf = buildEscPosReceiptBuffer(receiptDto, sWithLang);
      }

      const rawRes = await sendRawBytesToWindowsPrinter(check.printer.name, rawBuf, `Garagem #${receiptDto.order_number}`);
      updatePrintJobStatus(job.print_job_id, rawRes.status, rawRes.message || rawRes.error || '');
      if (!rawRes.success) {
        return res.status(502).json({
          success: false,
          status: rawRes.status,
          error: rawRes.error,
          job,
          receipt: receiptDto,
        });
      }
      db.logAudit(req.user.id, is_reprint ? 'RECEIPT_REPRINT' : 'RECEIPT_PRINT', 'Printing', `${job.print_job_id} -> ${check.printer.name} (${rawRes.status})`);
      return res.json({
        success: true,
        dispatched_backend: true,
        status: rawRes.status,
        hardware_confirmed: false,
        message: rawRes.message,
        job: updatePrintJobStatus(job.print_job_id, rawRes.status, rawRes.message),
        receipt: receiptDto,
        html,
        standalone_html: standaloneHtml,
      });
    }

    return res.json({
      success: true,
      dispatched_backend: false,
      job,
      receipt: receiptDto,
      html,
      standalone_html: standaloneHtml,
      escpos_base64: buildEscPosReceiptBuffer(receiptDto, sWithLang).toString('base64'),
    });
  } finally {
    releasePrintLock(lock.lockKey);
  }
});

// POST /api/print/test — Build or dispatch a GARAGEM BURGER PIZZA printer test slip
router.post('/test', requireAuth, async (req, res) => {
  const settings = db.data.app_settings || {};
  const targetPrinter = String(req.body?.printer_name || settings.printer_name || '').trim();
  const printMethod = ['windows_driver', 'escpos_raw', 'escpos_raster'].includes(req.body?.print_method || settings.print_method)
    ? (req.body?.print_method || settings.print_method)
    : 'windows_driver';

  const job = createPrintJobRecord({
    orderId: 0,
    invoiceNumber: 'TEST-1001',
    printerName: targetPrinter,
    method: printMethod,
    isReprint: false,
    isTest: true,
    status: 'CREATED',
    message: 'Printer test receipt prepared',
    copies: 1,
    userId: req.user?.id || null,
  });

  const receiptDto = buildTestReceiptData(settings, req.user, { printJobId: job.print_job_id });
  const html = renderPrintableReceiptHtml(receiptDto, settings);
  const standaloneHtml = renderStandalonePrintHtml(receiptDto, settings);
  const escposBuf = buildEscPosReceiptBuffer(receiptDto, settings);

  if (req.body?.dispatch_raw_backend && printMethod !== 'windows_driver') {
    const check = await verifySelectedPrinterStatus(targetPrinter);
    if (!check.ok) {
      updatePrintJobStatus(job.print_job_id, check.status, check.message);
      return res.status(400).json({ success: false, status: check.status, error: check.message, job, receipt: receiptDto });
    }
    if (isVirtualPrinterName(check.printer.name, check.printer.driverName)) {
      const msg = `"${check.printer.name}" is a virtual PDF printer and does not accept raw thermal ESC/POS commands.`;
      updatePrintJobStatus(job.print_job_id, 'FAILED', msg);
      return res.status(400).json({ success: false, status: 'FAILED', error: msg, job, receipt: receiptDto });
    }
    const rawRes = await sendRawBytesToWindowsPrinter(check.printer.name, escposBuf, 'Garagem Test Print');
    updatePrintJobStatus(job.print_job_id, rawRes.status, rawRes.message || rawRes.error || '');
    if (!rawRes.success) {
      return res.status(502).json({ success: false, status: rawRes.status, error: rawRes.error, job, receipt: receiptDto });
    }
    return res.json({
      success: true,
      dispatched_backend: true,
      status: rawRes.status,
      hardware_confirmed: false,
      message: rawRes.message,
      job,
      receipt: receiptDto,
      html,
      standalone_html: standaloneHtml,
    });
  }

  return res.json({
    success: true,
    dispatched_backend: false,
    job,
    receipt: receiptDto,
    html,
    standalone_html: standaloneHtml,
    escpos_base64: escposBuf.toString('base64'),
  });
});

export default router;
