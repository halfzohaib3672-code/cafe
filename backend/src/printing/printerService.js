import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import db from '../database/dbStore.js';

const execFileAsync = promisify(execFile);

// In-memory lock map preventing rapid double-click duplicate printing
const activePrintLocks = new Map();
const recentIdempotencyMap = new Map();
const PRINT_LOCK_TTL_MS = 2500;
const IDEMPOTENCY_TTL_MS = 30000;

export function isVirtualPrinterName(name = '', driver = '') {
  const hay = `${name} ${driver}`.toLowerCase();
  return /microsoft print to pdf|xps document writer|onenote|fax|adobe pdf|foxit.*pdf|cutepdf/i.test(hay);
}

export function isThermalCandidateName(name = '', driver = '', port = '') {
  const hay = `${name} ${driver} ${port}`.toLowerCase();
  return /pospro|pos-?58|pos-?80|pos58|pos80|xprinter|xp-58|xp-80|epson|tm-t|bixolon|rongta|blackcopper|thermal|receipt|usb00/i.test(hay);
}

function mapWin32PrinterStatus(printerState = 0, printerStatus = 3, workOffline = false, detectedErrorState = 0) {
  if (workOffline) return { code: 'OFFLINE', label: 'Offline (WorkOffline)', available: false };
  // Win32_Printer ExtendedDetectedErrorState / PrinterState bitmasks
  if (detectedErrorState === 4 || (printerState & 0x10) !== 0) {
    return { code: 'OUT_OF_PAPER', label: 'Out of Paper', available: false };
  }
  if (detectedErrorState === 5 || detectedErrorState === 6 || (printerState & 0x02) !== 0) {
    return { code: 'ERROR', label: 'Printer Error / Cover Open', available: false };
  }
  if ((printerState & 0x80) !== 0 || printerStatus === 7) {
    return { code: 'OFFLINE', label: 'Printer Disconnected / Offline', available: false };
  }
  // Status 3 = Idle, 4 = Printing, 5 = Warmup, 6 = Stopped Printing
  if (printerStatus === 4) return { code: 'ONLINE', label: 'Ready (Printing)', available: true };
  if (printerStatus === 3 || printerStatus === 5) return { code: 'ONLINE', label: 'Ready / Online', available: true };
  if (printerStatus === 1 || printerStatus === 2) return { code: 'UNKNOWN', label: 'Status Unknown', available: false };
  return { code: 'UNKNOWN', label: `Spooler Status (${printerStatus})`, available: true };
}

/**
 * Printer Detection Service:
 * Queries Windows Print Spooler (Win32_Printer + System.Drawing PaperSizes + PnP USB history).
 * Uses static PowerShell script with -NoProfile; never takes unsanitized shell arguments.
 */
export async function detectWindowsPrinters(electronPrinters = []) {
  const result = {
    platform: process.platform,
    printers: [],
    usb_history: [],
    recommended_printer: '',
    pospro_detected: false,
    virtual_only: true,
    error: null,
  };

  if (process.platform === 'win32') {
    const psScript = [
      "$ErrorActionPreference = 'SilentlyContinue'",
      "[Console]::OutputEncoding = [System.Text.Encoding]::UTF8",
      "Add-Type -AssemblyName System.Drawing",
      "$list = @()",
      "foreach ($p in (Get-CimInstance Win32_Printer)) {",
      "  $sizes = @()",
      "  $ps = New-Object System.Drawing.Printing.PrinterSettings",
      "  $ps.PrinterName = $p.Name",
      "  if ($ps.IsValid) {",
      "    foreach ($sz in $ps.PaperSizes) {",
      "      $sizes += [PSCustomObject]@{ name=$sz.PaperName; width_mm=[math]::Round($sz.Width * 0.254, 1); height_mm=[math]::Round($sz.Height * 0.254, 1) }",
      "    }",
      "  }",
      "  $list += [PSCustomObject]@{",
      "    name=$p.Name; driverName=$p.DriverName; portName=$p.PortName; isDefault=[bool]$p.Default;",
      "    workOffline=[bool]$p.WorkOffline; printerState=[int]$p.PrinterState; printerStatus=[int]$p.PrinterStatus;",
      "    detectedErrorState=[int]$p.ExtendedDetectedErrorState; isValid=[bool]$ps.IsValid; paperSizes=$sizes",
      "  }",
      "}",
      "$usb = @()",
      "foreach ($d in (Get-PnpDevice | Where-Object { $_.InstanceId -like '*USBPRINT*' -or $_.InstanceId -like '*VID_0416*' -or ($_.FriendlyName -match '\\bPOS\\b|POSPRO|POS-?58|POS-?80|Thermal|Receipt|Printer' -and $_.Class -eq 'USB') })) {",
      "  $usb += [PSCustomObject]@{ status=$d.Status; class=$d.Class; friendlyName=$d.FriendlyName; instanceId=$d.InstanceId; service=$d.Service }",
      "}",
      "[PSCustomObject]@{ printers=$list; usb=$usb } | ConvertTo-Json -Depth 5 -Compress",
    ].join('\n');

    try {
      const encodedPs = Buffer.from(psScript, 'utf16le').toString('base64');
      const { stdout } = await execFileAsync(
        'powershell.exe',
        ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encodedPs],
        { timeout: 9000, windowsHide: true, maxBuffer: 2 * 1024 * 1024 }
      );
      const parsed = JSON.parse(String(stdout || '{}').trim() || '{}');
      const winList = Array.isArray(parsed.printers) ? parsed.printers : (parsed.printers ? [parsed.printers] : []);
      const usbList = Array.isArray(parsed.usb) ? parsed.usb : (parsed.usb ? [parsed.usb] : []);

      result.usb_history = usbList;
      result.printers = winList.map((p) => {
        const isVirtual = isVirtualPrinterName(p.name, p.driverName);
        const isThermal = !isVirtual && isThermalCandidateName(p.name, p.driverName, p.portName);
        const statusInfo = mapWin32PrinterStatus(p.printerState, p.printerStatus, p.workOffline, p.detectedErrorState);
        const paperSizes = Array.isArray(p.paperSizes) ? p.paperSizes : (p.paperSizes ? [p.paperSizes] : []);
        const supports58mm = paperSizes.some((sz) => Number(sz.width_mm) >= 46 && Number(sz.width_mm) <= 62);
        return {
          name: String(p.name || ''),
          displayName: String(p.name || ''),
          driverName: String(p.driverName || ''),
          portName: String(p.portName || ''),
          connectionType: /^USB/i.test(p.portName) ? 'USB' : /^COM|^LPT/i.test(p.portName) ? 'SERIAL_PARALLEL' : /^PORTPROMPT/i.test(p.portName) ? 'VIRTUAL_FILE' : 'LOCAL_OR_NETWORK',
          isDefault: Boolean(p.isDefault),
          isVirtualPdf: isVirtual,
          isPosproCandidate: isThermal,
          workOffline: Boolean(p.workOffline),
          status: isVirtual ? 'VIRTUAL_PDF' : statusInfo.code,
          statusLabel: isVirtual ? 'Virtual PDF (Not Physical Roll)' : statusInfo.label,
          available: statusInfo.available,
          supports58mm,
          paperSizes,
          supportsDensityControl: false, // Unverified at driver level unless tested on physical hardware
          supportsAutoCut: false, // Unverified at hardware level until tested
          rawModeCompatible: !isVirtual && !/^PORTPROMPT/i.test(p.portName),
        };
      });
    } catch (err) {
      result.error = err?.message || 'Unable to query Windows printers';
    }
  }

  // Merge Electron getPrintersAsync entries if not already discovered
  if (Array.isArray(electronPrinters)) {
    for (const ep of electronPrinters) {
      if (!ep?.name) continue;
      if (!result.printers.some((p) => p.name.toLowerCase() === String(ep.name).toLowerCase())) {
        const isVirtual = isVirtualPrinterName(ep.name, ep.description);
        const isThermal = !isVirtual && isThermalCandidateName(ep.name, ep.description, '');
        result.printers.push({
          name: ep.name,
          displayName: ep.displayName || ep.name,
          driverName: ep.description || 'Electron Spooler Printer',
          portName: ep.options?.['printer-location'] || 'UNKNOWN',
          connectionType: 'UNKNOWN',
          isDefault: Boolean(ep.isDefault),
          isVirtualPdf: isVirtual,
          isPosproCandidate: isThermal,
          workOffline: false,
          status: ep.status === 0 ? (isVirtual ? 'VIRTUAL_PDF' : 'ONLINE') : 'UNKNOWN',
          statusLabel: isVirtual ? 'Virtual PDF' : (ep.status === 0 ? 'Ready (Electron)' : `Status ${ep.status}`),
          available: ep.status === 0 || ep.status === undefined,
          supports58mm: isThermal,
          paperSizes: [],
          supportsDensityControl: false,
          supportsAutoCut: false,
          rawModeCompatible: !isVirtual,
        });
      }
    }
  }

  const onlineThermal = result.printers.find((p) => p.isPosproCandidate && p.available);
  const anyPhysicalOnline = result.printers.find((p) => !p.isVirtualPdf && p.available);
  const anyDefault = result.printers.find((p) => p.isDefault) || result.printers[0] || null;
  result.pospro_detected = Boolean(onlineThermal || anyPhysicalOnline);
  result.virtual_only = result.printers.length > 0 && result.printers.every((p) => p.isVirtualPdf);
  result.recommended_printer = (onlineThermal || anyPhysicalOnline || anyDefault)?.name || '';
  return result;
}

export async function verifySelectedPrinterStatus(printerName, electronPrinters = []) {
  const detection = await detectWindowsPrinters(electronPrinters);
  const cleanName = String(printerName || '').trim();
  const match = cleanName
    ? detection.printers.find((p) => p.name.toLowerCase() === cleanName.toLowerCase())
    : null;

  if (!cleanName) {
    return {
      ok: false,
      status: 'NO_PRINTER_SELECTED',
      message: 'No thermal printer is selected in Settings. Choose an installed printer first.',
      printer: null,
      detection,
    };
  }
  if (!match) {
    return {
      ok: false,
      status: 'OFFLINE',
      message: `Selected printer "${cleanName}" is not installed or disconnected in Windows.`,
      printer: null,
      detection,
    };
  }
  if (!match.available || match.status === 'OFFLINE' || match.status === 'OUT_OF_PAPER' || match.status === 'ERROR') {
    return {
      ok: false,
      status: match.status,
      message: `Printer "${match.name}" is ${match.statusLabel}.`,
      printer: match,
      detection,
    };
  }
  return {
    ok: true,
    status: match.status,
    message: `${match.name} (${match.statusLabel})`,
    printer: match,
    detection,
  };
}

/**
 * Printer Communication (Windows Spooler RAW ESC/POS):
 * Writes raw binary file safely via Win32 winspool.Drv without shell string interpolation.
 */
export async function sendRawBytesToWindowsPrinter(printerName, rawBuffer, docName = 'Garagem Receipt') {
  if (process.platform !== 'win32') {
    return { success: false, status: 'FAILED', error: 'Win32 Raw printing is only supported on Windows.' };
  }
  const safePrinter = String(printerName || '').trim();
  if (!safePrinter || isVirtualPrinterName(safePrinter)) {
    return { success: false, status: 'FAILED', error: `Refusing RAW ESC/POS transmission to "${safePrinter || 'empty'}" (not a physical thermal printer).` };
  }
  if (!Buffer.isBuffer(rawBuffer) || rawBuffer.length === 0) {
    return { success: false, status: 'FAILED', error: 'Empty ESC/POS payload.' };
  }

  const tmpPath = path.join(os.tmpdir(), `garagem_raw_${Date.now()}_${Math.random().toString(36).slice(2, 8)}.bin`);
  fs.writeFileSync(tmpPath, rawBuffer);

  const csAndInvoke = `
$ErrorActionPreference = 'Stop'
$printerName = $env:GARAGEM_PRINTER_NAME
$binPath = $env:GARAGEM_RAW_FILE
$docName = $env:GARAGEM_DOC_NAME
$bytes = [System.IO.File]::ReadAllBytes($binPath)

$code = @"
using System;
using System.Runtime.InteropServices;

public class GaragemWinSpoolRaw {
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
  public class DOCINFOA {
    [MarshalAs(UnmanagedType.LPWStr)] public string pDocName;
    [MarshalAs(UnmanagedType.LPWStr)] public string pOutputFile;
    [MarshalAs(UnmanagedType.LPWStr)] public string pDataType;
  }

  [DllImport("winspool.Drv", EntryPoint="OpenPrinterW", SetLastError=true, CharSet=CharSet.Unicode)]
  public static extern bool OpenPrinter(string src, out IntPtr hPrinter, IntPtr pd);

  [DllImport("winspool.Drv", EntryPoint="ClosePrinter", SetLastError=true)]
  public static extern bool ClosePrinter(IntPtr hPrinter);

  [DllImport("winspool.Drv", EntryPoint="StartDocPrinterW", SetLastError=true, CharSet=CharSet.Unicode)]
  public static extern bool StartDocPrinter(IntPtr hPrinter, Int32 level, [In, MarshalAs(UnmanagedType.LPStruct)] DOCINFOA di);

  [DllImport("winspool.Drv", EntryPoint="EndDocPrinter", SetLastError=true)]
  public static extern bool EndDocPrinter(IntPtr hPrinter);

  [DllImport("winspool.Drv", EntryPoint="StartPagePrinter", SetLastError=true)]
  public static extern bool StartPagePrinter(IntPtr hPrinter);

  [DllImport("winspool.Drv", EntryPoint="EndPagePrinter", SetLastError=true)]
  public static extern bool EndPagePrinter(IntPtr hPrinter);

  [DllImport("winspool.Drv", EntryPoint="WritePrinter", SetLastError=true)]
  public static extern bool WritePrinter(IntPtr hPrinter, IntPtr pBytes, Int32 dwCount, out Int32 dwWritten);

  public static string SendBytes(string szPrinterName, byte[] data, string docTitle) {
    IntPtr hPrinter = IntPtr.Zero;
    if (!OpenPrinter(szPrinterName, out hPrinter, IntPtr.Zero)) {
      return "ERR_OPEN:" + Marshal.GetLastWin32Error();
    }
    try {
      DOCINFOA di = new DOCINFOA();
      di.pDocName = docTitle;
      di.pDataType = "RAW";
      if (!StartDocPrinter(hPrinter, 1, di)) {
        return "ERR_STARTDOC:" + Marshal.GetLastWin32Error();
      }
      try {
        if (!StartPagePrinter(hPrinter)) {
          return "ERR_STARTPAGE:" + Marshal.GetLastWin32Error();
        }
        try {
          IntPtr pUnmanaged = Marshal.AllocCoTaskMem(data.Length);
          try {
            Marshal.Copy(data, 0, pUnmanaged, data.Length);
            Int32 written = 0;
            bool ok = WritePrinter(hPrinter, pUnmanaged, data.Length, out written);
            if (!ok || written != data.Length) {
              return "ERR_WRITE:" + Marshal.GetLastWin32Error() + ":written=" + written;
            }
          } finally {
            Marshal.FreeCoTaskMem(pUnmanaged);
          }
        } finally {
          EndPagePrinter(hPrinter);
        }
      } finally {
        EndDocPrinter(hPrinter);
      }
    } finally {
      ClosePrinter(hPrinter);
    }
    return "OK:" + data.Length;
  }
}
"@
Add-Type -TypeDefinition $code -Language CSharp
$res = [GaragemWinSpoolRaw]::SendBytes($printerName, $bytes, $docName)
Write-Output $res
`;

  try {
    const encodedCmd = Buffer.from(csAndInvoke, 'utf16le').toString('base64');
    const { stdout } = await execFileAsync(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encodedCmd],
      {
        timeout: 12000,
        windowsHide: true,
        env: {
          ...process.env,
          GARAGEM_PRINTER_NAME: safePrinter,
          GARAGEM_RAW_FILE: tmpPath,
          GARAGEM_DOC_NAME: String(docName || 'Garagem Receipt').slice(0, 64),
        },
      }
    );
    const out = String(stdout || '').trim();
    if (out.startsWith('OK:')) {
      // Spooler accepted the bytes; bidirectional hardware confirmation isn't exposed over one-way RAW spooler.
      return {
        success: true,
        status: 'SUBMITTED_TO_PRINTER',
        hardwareConfirmed: false,
        message: `Submitted ${rawBuffer.length} ESC/POS bytes to Windows spooler (${safePrinter}). Physical ink completion unverified over USB spooler.`,
      };
    }
    return {
      success: false,
      status: 'FAILED',
      hardwareConfirmed: false,
      error: out || 'Unknown spooler failure',
    };
  } catch (err) {
    return {
      success: false,
      status: 'FAILED',
      hardwareConfirmed: false,
      error: err?.message || 'Raw spooler dispatch error',
    };
  } finally {
    try { fs.unlinkSync(tmpPath); } catch {}
  }
}

// ----------------------------------------------------------------------------
// PRINT JOB MANAGER & DUPLICATE-CLICK GUARD (Separated from Orders Table)
// ----------------------------------------------------------------------------
function cleanupExpiredLocks() {
  const now = Date.now();
  for (const [k, ts] of activePrintLocks.entries()) {
    if (now - ts > PRINT_LOCK_TTL_MS) activePrintLocks.delete(k);
  }
  for (const [k, job] of recentIdempotencyMap.entries()) {
    if (now - job.ts > IDEMPOTENCY_TTL_MS) recentIdempotencyMap.delete(k);
  }
}

export function acquirePrintLock(orderId, clientRequestId = '') {
  cleanupExpiredLocks();
  if (clientRequestId && recentIdempotencyMap.has(clientRequestId)) {
    return { ok: false, duplicate: true, existingJob: recentIdempotencyMap.get(clientRequestId).job };
  }
  const lockKey = `order:${Number(orderId) || 0}`;
  if (activePrintLocks.has(lockKey)) {
    return { ok: false, inFlight: true, existingJob: null };
  }
  activePrintLocks.set(lockKey, Date.now());
  return { ok: true, lockKey };
}

export function releasePrintLock(lockKey) {
  if (lockKey) activePrintLocks.delete(lockKey);
}

export function createPrintJobRecord({ orderId, invoiceNumber, printerName, method, isReprint, isTest, status, message, copies = 1, userId = null, clientRequestId = '' }) {
  if (!Array.isArray(db.data.print_jobs)) db.data.print_jobs = [];
  const nextSeq = db.data.print_jobs.length ? Math.max(...db.data.print_jobs.map((j) => Number(j.seq) || 0)) + 1 : 1;
  const jobId = `PJ-${Date.now().toString(36).toUpperCase()}-${nextSeq}`;
  const job = {
    seq: nextSeq,
    print_job_id: jobId,
    order_id: Number(orderId || 0),
    invoice_number: String(invoiceNumber || ''),
    printer_name: String(printerName || ''),
    method: String(method || 'windows_driver'),
    copies: Math.max(1, Math.min(3, Number(copies) || 1)),
    is_reprint: Boolean(isReprint),
    is_test: Boolean(isTest),
    status: String(status || 'CREATED'),
    status_message: String(message || ''),
    user_id: userId,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };
  db.data.print_jobs.unshift(job);
  if (db.data.print_jobs.length > 500) {
    db.data.print_jobs.length = 500;
  }
  if (clientRequestId) {
    recentIdempotencyMap.set(clientRequestId, { ts: Date.now(), job });
  }
  db.save();
  return job;
}

export function updatePrintJobStatus(jobId, status, message = '') {
  if (!Array.isArray(db.data.print_jobs)) return null;
  const job = db.data.print_jobs.find((j) => j.print_job_id === jobId);
  if (!job) return null;
  job.status = String(status || job.status);
  if (message) job.status_message = String(message);
  job.updated_at = new Date().toISOString();
  db.save();
  return job;
}

export function getRecentPrintJobs(limit = 40) {
  return (db.data.print_jobs || []).slice(0, Math.min(100, Math.max(1, Number(limit) || 40)));
}
