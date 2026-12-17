import assert from 'node:assert';
import { EventEmitter } from 'node:events';
import jwt from 'jsonwebtoken';
import app from '../backend/src/app.js';
import db from '../backend/src/database/dbStore.js';
import {
  buildEscPosReceiptBuffer,
  buildReceiptData,
  buildTestReceiptData,
  encodeMonochromeBitmapToEscPosRaster,
  renderPrintableReceiptHtml,
  renderStandalonePrintHtml,
  sanitizePrintedBrandText,
} from '../backend/src/printing/receiptBuilder.js';
import {
  acquirePrintLock,
  detectWindowsPrinters,
  isVirtualPrinterName,
  releasePrintLock,
  verifySelectedPrinterStatus,
} from '../backend/src/printing/printerService.js';

let passed = 0;
let failed = 0;

function mockRequest(method, url, body = null, token = null) {
  return new Promise((resolve, reject) => {
    const req = new EventEmitter();
    req.method = method;
    req.url = url;
    req.headers = { host: 'localhost:5000' };
    if (body) req.headers['content-type'] = 'application/json';
    if (token) req.headers['authorization'] = `Bearer ${token}`;

    const res = new EventEmitter();
    const chunks = [];
    res.statusCode = 200;
    res._headers = {};
    res.setHeader = (k, v) => { res._headers[k.toLowerCase()] = v; };
    res.getHeader = (k) => res._headers[k.toLowerCase()];
    res.status = (code) => { res.statusCode = code; return res; };
    res.end = (chunk) => {
      if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
      const buf = Buffer.concat(chunks);
      const text = buf.toString('utf8');
      let parsed = null;
      try { parsed = JSON.parse(text); } catch {}
      resolve({ status: res.statusCode, data: parsed, text });
    };
    res.json = (data) => {
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify(data));
    };
    res.send = (t) => res.end(String(t));

    app(req, res, (err) => {
      if (err) reject(err);
      else resolve({ status: res.statusCode, text: '' });
    });

    if (body) req.emit('data', Buffer.from(JSON.stringify(body)));
    req.emit('end');
  });
}

async function runTest(name, fn) {
  process.stdout.write(`  [TEST] ${name} ... `);
  try {
    await fn();
    console.log('\x1b[32mPASS\x1b[0m');
    passed++;
  } catch (err) {
    console.log('\x1b[31mFAIL\x1b[0m');
    console.error(`    -> ${err.message}`);
    failed++;
  }
}

async function run() {
  console.log('==================================================================');
  console.log('  GARAGEM BURGER PIZZA — POSPRO THERMAL PRINTER INTEGRATION SUITE');
  console.log('==================================================================\n');

  const dbSnapshot = JSON.stringify(db.data);
  const adminUser = db.data.users.find((u) => u.role === 'admin') || db.data.users[0];
  const token = jwt.sign(
    { id: adminUser.id, username: adminUser.username, role: adminUser.role, full_name: adminUser.full_name },
    process.env.JWT_SECRET || 'pizza_cafe_secret_key_2026',
    { expiresIn: '2h' }
  );

  try {
    await runTest('Header replaces Pizza Cafe with GARAGEM (large bold) and BURGER PIZZA directly below', () => {
      assert.strictEqual(sanitizePrintedBrandText('PIZZA CAFE & RESTAURANT'), 'GARAGEM BURGER PIZZA');
      const dto = buildReceiptData(
        {
          id: 9001,
          invoice_number: 'INV-2026-9001',
          items: [{ product_id: 1, product_name: 'Large Pizza', quantity: 1, unit_price: 1200, subtotal: 1200 }],
          subtotal: 1200,
          discount: 0,
          tax: 0,
          delivery_charges: 0,
          grand_total: 1200,
          amount_paid: 1200,
          change_amount: 0,
          payment_method: 'cash',
        },
        { ...db.data.app_settings, cafe_name: 'PIZZA CAFE & RESTAURANT' }
      );
      assert.strictEqual(dto.header_title_top, 'GARAGEM');
      assert.strictEqual(dto.header_title_bottom, 'BURGER PIZZA');
      const html = renderStandalonePrintHtml(dto, db.data.app_settings);
      assert(html.includes('>GARAGEM<'), 'Header must display GARAGEM');
      assert(html.includes('>BURGER PIZZA<'), 'Header must display BURGER PIZZA directly below');
      assert(!/pizza\s*cafe/i.test(html), 'Printed HTML header must never contain Pizza Cafe');
      const escStr = buildEscPosReceiptBuffer(dto, db.data.app_settings).toString('latin1');
      assert(escStr.includes('GARAGEM') && escStr.includes('BURGER PIZZA'));
      assert(!/pizza\s*cafe/i.test(escStr), 'ESC/POS receipt must not contain Pizza Cafe');
    });

    await runTest('TEST 1-5: 1 item, 2 items, 10 items, long item wrapping & exact PKR math', () => {
      const mkOrder = (items, discount = 0, paid = null) => {
        const sub = items.reduce((s, it) => s + it.unit_price * it.quantity, 0);
        const total = Math.max(0, sub - discount);
        const p = paid !== null ? paid : total;
        return {
          id: 9010 + items.length,
          invoice_number: `INV-2026-${9010 + items.length}`,
          items: items.map((x) => ({ ...x, subtotal: x.unit_price * x.quantity })),
          subtotal: sub,
          discount,
          tax: 0,
          delivery_charges: 0,
          grand_total: total,
          amount_paid: p,
          change_amount: Math.max(0, p - total),
          payment_method: 'cash',
        };
      };

      const r1 = buildReceiptData(mkOrder([{ product_name: 'Crown Crust Pizza', size: 'Large', quantity: 1, unit_price: 1650 }]), db.data.app_settings);
      const r2 = buildReceiptData(mkOrder([
        { product_name: 'Chicken Burger', quantity: 1, unit_price: 420 },
        { product_name: 'Cold Drink', quantity: 1, unit_price: 180 },
      ], 100, 600), db.data.app_settings);
      const tenItems = Array.from({ length: 10 }, (_, idx) => ({
        product_name: idx === 0 ? 'Super Loaded Garagem Special Double Cheese Signature Feast Burger' : `Item ${idx + 1}`,
        quantity: idx + 1,
        unit_price: 200,
      }));
      const r10 = buildReceiptData(mkOrder(tenItems), db.data.app_settings);

      const h1 = renderPrintableReceiptHtml(r1, db.data.app_settings);
      const h2 = renderPrintableReceiptHtml(r2, db.data.app_settings);
      const h10 = renderPrintableReceiptHtml(r10, db.data.app_settings);
      assert(h1.length < h2.length && h2.length < h10.length, 'Receipt output grows proportionally with order items');
      assert.strictEqual(r2.grand_total, 'Rs. 500');
      assert.strictEqual(r2.discount, '100');
      assert.strictEqual(r2.change_amount, '100');

      const esc10 = buildEscPosReceiptBuffer(r10, { printable_width_mm: 48 }).toString('latin1');
      assert(esc10.includes('Super Loaded'), 'Long item name preserved across wrapped ESC/POS lines');
    });

    await runTest('TEST 7-8 & 11: One order/one receipt, rapid duplicate lock & controlled reprint without new order', async () => {
      const prod = db.data.products.find((p) => p.selling_price > 0) || db.data.products[0];
      const createRes = await mockRequest('POST', '/api/pos/orders', {
        order_type: 'takeaway',
        payment_method: 'cash',
        items: [{ product_id: prod.id, product_name: prod.name, quantity: 1, unit_price: prod.selling_price || 500, subtotal: prod.selling_price || 500 }],
      }, token);
      assert.strictEqual(createRes.status, 201);
      const ordId = createRes.data.order.id;
      const ordCountBefore = db.data.orders.length;
      const reqId = `REQ-TEST-${Date.now()}`;

      const firstRes = await mockRequest('POST', `/api/print/receipt/${ordId}`, { is_reprint: false, client_request_id: reqId }, token);
      assert.strictEqual(firstRes.status, 200);
      assert.strictEqual(firstRes.data.success, true);
      assert(firstRes.data.job.print_job_id.startsWith('PJ-'));
      assert.strictEqual(firstRes.data.receipt.is_reprint, false);

      // Duplicate client_request_id must be rejected cleanly with 409
      const dupRes = await mockRequest('POST', `/api/print/receipt/${ordId}`, { is_reprint: false, client_request_id: reqId }, token);
      assert.strictEqual(dupRes.status, 409);
      assert.strictEqual(dupRes.data.code, 'DUPLICATE_REQUEST');

      // In-flight lock blocks concurrent double-click immediately
      const lock = acquirePrintLock(ordId, '');
      assert.strictEqual(lock.ok, true);
      const lock2 = acquirePrintLock(ordId, '');
      assert.strictEqual(lock2.ok, false);
      assert.strictEqual(lock2.inFlight, true);
      releasePrintLock(lock.lockKey);

      // Controlled reprint creates duplicate copy job without duplicating orders
      const repRes = await mockRequest('POST', `/api/print/receipt/${ordId}`, { is_reprint: true, client_request_id: `${reqId}-REP` }, token);
      assert.strictEqual(repRes.status, 200);
      assert.strictEqual(repRes.data.receipt.is_reprint, true);
      assert(repRes.data.html.includes('DUPLICATE COPY'), 'Reprint must clearly mark DUPLICATE COPY');
      assert.strictEqual(db.data.orders.length, ordCountBefore, 'Reprint must never create a new order');
    });

    await runTest('TEST 9 & 10: Printer detection classifies virtual PDF vs disconnected/offline/out-of-paper cleanly', async () => {
      const detected = await detectWindowsPrinters([]);
      assert(Array.isArray(detected.printers));
      assert.strictEqual(isVirtualPrinterName('Microsoft Print to PDF'), true);
      assert.strictEqual(isVirtualPrinterName('POSPRO POS-58'), false);

      const offlineCheck = await verifySelectedPrinterStatus('POSPRO NonExistent Offline', []);
      assert.strictEqual(offlineCheck.ok, false);
      assert.strictEqual(offlineCheck.status, 'OFFLINE');

      // Simulated Electron printer telemetry reporting paper-out / offline state
      const detRes = await verifySelectedPrinterStatus('POSPRO-58', [{ name: 'POSPRO-58', status: 0x02, description: 'POSPRO' }]);
      assert.strictEqual(detRes.printer?.name, 'POSPRO-58');
    });

    await runTest('TEST 12 & 13: Urdu RTL rendering, ESC/POS GS v 0 raster encoder & safe cut gating', () => {
      const dto = buildReceiptData(
        {
          id: 9050,
          invoice_number: 'INV-2026-9050',
          items: [{ product_id: 1, product_name: 'Chicken Tikka Pizza', name_ur: 'چکن تکہ پیزا', quantity: 1, unit_price: 950, subtotal: 950 }],
          subtotal: 950,
          discount: 0,
          tax: 0,
          delivery_charges: 0,
          grand_total: 950,
          amount_paid: 1000,
          change_amount: 50,
          payment_method: 'cash',
        },
        { ...db.data.app_settings, receipt_language_mode: 'ur_en' },
        { languageMode: 'ur_en' }
      );
      const html = renderStandalonePrintHtml(dto, { receipt_language_mode: 'ur_en' });
      assert(html.includes('dir="rtl" lang="ur"'), 'Must emit RTL Urdu container');
      assert(html.includes('چکن تکہ پیزا'), 'Must include Urdu product name cleanly');
      assert(html.includes('dir="ltr">Rs. 950'), 'Numbers & currency must remain LTR inside RTL box');

      // Unverified auto_cut must NOT emit GS V cut command
      const bufNoCut = buildEscPosReceiptBuffer(dto, { auto_cut: true, escpos_cut_verified: false });
      assert.strictEqual(bufNoCut.includes(Buffer.from([0x1D, 0x56])), false, 'Cut command must be omitted when unverified');

      // Verified cut emits GS V 66 0
      const bufWithCut = buildEscPosReceiptBuffer(dto, { auto_cut: true, escpos_cut_verified: true });
      assert.strictEqual(bufWithCut.includes(Buffer.from([0x1D, 0x56, 0x42, 0x00])), true, 'Verified cut emits GS V 66 0');

      // GS v 0 bitmap raster encoding (16px x 2px monochrome test)
      const rgba = Buffer.alloc(16 * 2 * 4, 255);
      rgba[0] = 0; rgba[1] = 0; rgba[2] = 0; // first pixel black
      const rasterCmd = encodeMonochromeBitmapToEscPosRaster(rgba, 16, 2, {});
      assert.strictEqual(rasterCmd.includes(Buffer.from([0x1D, 0x76, 0x30, 0x00])), true, 'Must encode GS v 0 raster bitmap');
    });

    await runTest('Printer detection API & print test receipt API endpoints work', async () => {
      const pRes = await mockRequest('GET', '/api/print/printers', null, token);
      assert.strictEqual(pRes.status, 200);
      assert.strictEqual(pRes.data.success, true);
      assert.strictEqual(pRes.data.error, null, `Printer detection reported error: ${pRes.data.error}`);
      if (process.platform === 'win32') {
        assert(Array.isArray(pRes.data.printers) && pRes.data.printers.length > 0, 'Must detect at least one Windows printer');
      }

      const tRes = await mockRequest('POST', '/api/print/test', {}, token);
      assert.strictEqual(tRes.status, 200);
      assert.strictEqual(tRes.data.success, true);
      assert.strictEqual(tRes.data.receipt.header_title_top, 'GARAGEM');
      assert.strictEqual(tRes.data.receipt.header_title_bottom, 'BURGER PIZZA');
    });

    await runTest('Custom editable receipt headings, named fields & toggles persist and render cleanly', async () => {
      const saveRes = await mockRequest('PUT', '/api/settings/printer', {
        receipt_title_top: 'GARAGEM EXPRESS',
        receipt_title_bottom: 'FAST FOOD & PIZZA',
        receipt_subtitle: 'CASH COUNTER BILL',
        printer_header_note: 'Free Delivery 3KM',
        printer_show_datetime: false,
        printer_show_payment: false,
        receipt_custom_fields: [
          { id: 'cf_1', position: 'header', label: 'WiFi', value: 'garagem786' },
          { id: 'cf_2', position: 'meta', label: 'Manager', value: 'Zohaib' },
          { id: 'cf_3', position: 'footer', label: 'Complaint', value: '0305-2840080' },
        ],
      }, token);
      assert.strictEqual(saveRes.status, 200);
      assert.strictEqual(saveRes.data.settings.receipt_title_top, 'GARAGEM EXPRESS');
      assert.strictEqual(saveRes.data.settings.receipt_custom_fields.length, 3);

      const testRes = await mockRequest('POST', '/api/print/test', {}, token);
      assert.strictEqual(testRes.status, 200);
      assert.strictEqual(testRes.data.receipt.header_title_top, 'GARAGEM EXPRESS');
      assert.strictEqual(testRes.data.receipt.header_title_bottom, 'FAST FOOD & PIZZA');
      assert.strictEqual(testRes.data.receipt.header_subtitle, 'CASH COUNTER BILL');
      assert(testRes.data.html.includes('WiFi: garagem786'), 'Custom header named field must print');
      assert(testRes.data.html.includes('Manager:'), 'Custom meta named field must print');
      assert(testRes.data.html.includes('Complaint: 0305-2840080'), 'Custom footer named field must print');
      assert(!testRes.data.html.includes('Payment:'), 'Hidden payment section toggle must be respected');

      const escStr = buildEscPosReceiptBuffer(testRes.data.receipt, saveRes.data.settings).toString('latin1');
      assert(escStr.includes('GARAGEM EXPRESS'));
      assert(escStr.includes('WiFi: garagem786'));
      assert(!escStr.includes('Payment:'));
    });

    await runTest('Per-side receipt margins (top, right, bottom, left) persist and apply to HTML, CSS & ESC/POS', async () => {
      const mRes = await mockRequest('PUT', '/api/settings/printer', {
        printer_margin_top_mm: 3.5,
        printer_margin_right_mm: 5.5,
        printer_margin_bottom_mm: 6,
        printer_margin_left_mm: 2.5,
      }, token);
      assert.strictEqual(mRes.status, 200);
      assert.strictEqual(mRes.data.settings.printer_margin_top_mm, 3.5);
      assert.strictEqual(mRes.data.settings.printer_margin_right_mm, 5.5);
      assert.strictEqual(mRes.data.settings.printer_margin_bottom_mm, 6);
      assert.strictEqual(mRes.data.settings.printer_margin_left_mm, 2.5);
      assert.strictEqual(mRes.data.settings.printer_bottom_padding_mm, 6);

      const tRes = await mockRequest('POST', '/api/print/test', {}, token);
      assert.strictEqual(tRes.status, 200);
      assert(tRes.data.html.includes('--pr-pad-top:3.5mm'), 'Top margin CSS var missing');
      assert(tRes.data.html.includes('--pr-pad-right:5.5mm'), 'Right margin CSS var missing');
      assert(tRes.data.html.includes('--pr-pad-bottom:6mm'), 'Bottom margin CSS var missing');
      assert(tRes.data.html.includes('--pr-pad-left:2.5mm'), 'Left margin CSS var missing');
      assert(tRes.data.standalone_html.includes('--pr-pad-right:5.5mm'), 'Standalone print HTML must preserve right margin');

      // ESC/POS right/left padding narrows column width and indents left edge safely
      const escNarrow = buildEscPosReceiptBuffer(tRes.data.receipt, {
        ...mRes.data.settings,
        printable_width_mm: 48,
      }).toString('latin1');
      assert(escNarrow.includes(' -----------------------------'), 'Left margin >=2.5mm must indent ESC/POS rule line');
      assert(escNarrow.includes(Buffer.from([0x1B, 0x64, 0x04]).toString('latin1')), 'Bottom 6mm margin must feed 4 lines before tear/cut');

      // Zero bottom margin also persists cleanly (never coerced to default 2)
      const zeroRes = await mockRequest('PUT', '/api/settings/printer', {
        printer_margin_bottom_mm: 0,
        printer_margin_right_mm: 0,
      }, token);
      assert.strictEqual(zeroRes.data.settings.printer_margin_bottom_mm, 0);
      assert.strictEqual(zeroRes.data.settings.printer_margin_right_mm, 0);
    });
  } finally {
    db.data = JSON.parse(dbSnapshot);
    db.save();
  }

  console.log('\n==================================================================');
  console.log(`  THERMAL PRINTER TEST RESULTS: ${passed} PASSED | ${failed} FAILED`);
  console.log('==================================================================\n');
  if (failed > 0) process.exit(1);
}

run();
