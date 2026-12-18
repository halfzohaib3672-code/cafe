const { app, BrowserWindow, ipcMain, Menu, shell, dialog } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');

app.setName('Garagem Ham Burger POS');
app.setAppUserModelId('com.garagemhamburger.pizzacafepos');

// Single-instance lock prevents duplicate POS windows or port conflicts
const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  app.quit();
}

let mainWindow = null;
let httpServer = null;
let activePort = Number(process.env.PORT || 5000);
let serverUrl = process.env.PIZZA_SERVER_URL || `http://localhost:${activePort}`;

function writeDesktopLog(level, message) {
  try {
    const userDataDir = app.getPath('userData');
    const logDir = path.join(userDataDir, 'logs');
    fs.mkdirSync(logDir, { recursive: true });
    const logPath = path.join(logDir, 'desktop.log');
    fs.appendFileSync(logPath, `[${new Date().toISOString()}] [${level}] ${message}\n`, 'utf8');
  } catch (e) {}
}

process.on('uncaughtException', (err) => {
  writeDesktopLog('ERROR', `Uncaught exception: ${err?.stack || err?.message || err}`);
});

writeDesktopLog('INFO', `main.cjs loaded pid=${process.pid} gotTheLock=${gotTheLock}`);

function resolveAppIcon() {
  const candidates = [
    path.join(__dirname, 'build', 'icon.png'),
    path.join(__dirname, 'build', 'icon.ico'),
    path.join(process.resourcesPath || '', 'icon.png'),
    path.join(process.resourcesPath || '', 'icon.ico'),
    path.join(__dirname, '..', 'frontend', 'public', 'uploads', 'branding', 'garagem_logo_192.png'),
    path.join(process.resourcesPath || '', 'app.asar.unpacked', 'frontend', 'public', 'uploads', 'branding', 'garagem_logo_192.png'),
  ];
  return candidates.find((p) => p && fs.existsSync(p));
}

function listenOnAvailablePort(expressApp, startPort = 5000, maxAttempts = 25) {
  return new Promise((resolve, reject) => {
    let port = startPort;
    const tryListen = () => {
      const srv = expressApp.listen(port, '0.0.0.0', () => {
        process.env.PORT = String(port);
        resolve({ server: srv, port });
      });
      srv.once('error', (err) => {
        if (err && err.code === 'EADDRINUSE' && port < startPort + maxAttempts) {
          port += 1;
          tryListen();
        } else {
          reject(err);
        }
      });
    };
    tryListen();
  });
}

async function startEmbeddedBackend() {
  if (httpServer) return serverUrl;

  const userDataDir = app.getPath('userData');
  process.env.PIZZA_USER_DATA_DIR = userDataDir;
  process.env.PIZZA_DESKTOP_APP = '1';
  writeDesktopLog('INFO', `Starting embedded backend with userData=${userDataDir}`);

  const appModulePath = path.join(__dirname, '..', 'backend', 'src', 'app.js');
  const mod = await import(pathToFileURL(appModulePath).href);
  const expressApp = mod.default;

  const startPort = Number(process.env.PORT || 5000);
  const { server, port } = await listenOnAvailablePort(expressApp, startPort);
  httpServer = server;
  activePort = port;
  serverUrl = `http://localhost:${port}`;
  writeDesktopLog('INFO', `Embedded backend listening on ${serverUrl}`);
  return serverUrl;
}

function createWindow() {
  const iconPath = resolveAppIcon();
  writeDesktopLog('INFO', `Creating BrowserWindow (icon=${iconPath || 'none'}) loading ${serverUrl}`);
  mainWindow = new BrowserWindow({
    width: 1320,
    height: 860,
    minWidth: 1024,
    minHeight: 700,
    title: 'GARAGEM HAM BURGER — Pizza Cafe POS',
    icon: iconPath,
    backgroundColor: '#09090d',
    show: true,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/i.test(url) && !url.startsWith(serverUrl)) {
      shell.openExternal(url).catch(() => {});
      return { action: 'deny' };
    }
    return { action: 'allow' };
  });

  mainWindow.loadURL(serverUrl);

  mainWindow.once('ready-to-show', () => {
    writeDesktopLog('INFO', 'Main window ready-to-show');
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.maximize();
      mainWindow.show();
    }
  });

  mainWindow.webContents.once('did-finish-load', () => {
    writeDesktopLog('INFO', `Renderer finished load: ${mainWindow?.webContents.getURL()}`);
  });

  mainWindow.webContents.on('render-process-gone', (event, details) => {
    writeDesktopLog('ERROR', `Renderer process gone: ${details?.reason || 'unknown'} (exitCode=${details?.exitCode})`);
  });

  mainWindow.webContents.on('did-fail-load', (event, errorCode, errorDesc) => {
    writeDesktopLog('WARN', `did-fail-load (${errorCode}): ${errorDesc}`);
    setTimeout(() => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.loadURL(serverUrl).catch(() => {});
      }
    }, 600);
  });

  mainWindow.on('closed', () => {
    writeDesktopLog('INFO', 'Main window closed');
    mainWindow = null;
  });
}

ipcMain.handle('get-printers', async () => {
  const electronList = mainWindow ? await mainWindow.webContents.getPrintersAsync() : [];
  try {
    const svcMod = await import(pathToFileURL(path.join(__dirname, '..', 'backend', 'src', 'printing', 'printerService.js')).href);
    return await svcMod.detectWindowsPrinters(electronList);
  } catch (err) {
    writeDesktopLog('WARN', `get-printers fallback: ${err?.message || err}`);
    return { platform: process.platform, printers: electronList, usb_history: [], error: err?.message || null };
  }
});

ipcMain.handle('print-raw-escpos', async (_event, payload = {}) => {
  if (!mainWindow) return { success: false, status: 'FAILED', error: 'No active window' };
  try {
    const electronList = await mainWindow.webContents.getPrintersAsync();
    const svcMod = await import(pathToFileURL(path.join(__dirname, '..', 'backend', 'src', 'printing', 'printerService.js')).href);
    const builderMod = await import(pathToFileURL(path.join(__dirname, '..', 'backend', 'src', 'printing', 'receiptBuilder.js')).href);

    const targetPrinter = String(payload.deviceName || '').trim();
    const check = await svcMod.verifySelectedPrinterStatus(targetPrinter, electronList);
    if (!check.ok) {
      return { success: false, status: check.status, error: check.message };
    }
    if (svcMod.isVirtualPrinterName(check.printer.name, check.printer.driverName)) {
      return {
        success: false,
        status: 'FAILED',
        error: `"${check.printer.name}" is a virtual PDF printer and cannot execute raw ESC/POS commands.`,
      };
    }

    let rawBuf;
    if (payload.rasterRgbaBase64 && Number(payload.rasterWidthPx) > 0 && Number(payload.rasterHeightPx) > 0) {
      const pxBuf = Buffer.from(String(payload.rasterRgbaBase64), 'base64');
      rawBuf = builderMod.encodeMonochromeBitmapToEscPosRaster(
        pxBuf,
        Number(payload.rasterWidthPx),
        Number(payload.rasterHeightPx),
        payload.settings || {}
      );
    } else if (payload.escposBase64) {
      rawBuf = Buffer.from(String(payload.escposBase64), 'base64');
    } else {
      return { success: false, status: 'FAILED', error: 'Missing raw receipt payload' };
    }

    const res = await svcMod.sendRawBytesToWindowsPrinter(
      check.printer.name,
      rawBuf,
      payload.docName || 'GARAGEM BURGER PIZZA Receipt'
    );
    return res;
  } catch (err) {
    writeDesktopLog('WARN', `print-raw-escpos error: ${err?.message || err}`);
    return { success: false, status: 'FAILED', error: err?.message || 'Raw print failed' };
  }
});

ipcMain.handle('print-receipt', async (_event, payload = {}) => {
  if (!mainWindow) return { success: false, status: 'FAILED', error: 'No active window' };

  const svcMod = await import(pathToFileURL(path.join(__dirname, '..', 'backend', 'src', 'printing', 'printerService.js')).href);
  const electronList = await mainWindow.webContents.getPrintersAsync();
  const requestedPrinter = String(payload.deviceName || '').trim();
  const useSilent = payload.silent === true && Boolean(requestedPrinter);

  // Pre-flight availability check when a specific printer or silent mode is configured
  let verifiedPrinter = null;
  if (requestedPrinter) {
    const check = await svcMod.verifySelectedPrinterStatus(requestedPrinter, electronList);
    if (!check.ok) {
      writeDesktopLog('WARN', `Printer pre-flight blocked (${check.status}): ${check.message}`);
      return { success: false, status: check.status, error: check.message };
    }
    verifiedPrinter = check.printer;
  }

  // Dedicated hidden offscreen print window isolates receipt from POS menus/buttons/sidebars
  if (payload.standaloneHtml) {
    let printWin = null;
    try {
      const paperWidthMm = Math.min(82, Math.max(48, Number(payload.paperWidthMm) || 58));
      const bottomFeedMm = Math.min(10, Math.max(0, Number(payload.bottomFeedMm ?? 0)));
      const copies = Math.min(3, Math.max(1, Number(payload.copies) || 1));

      printWin = new BrowserWindow({
        show: false,
        width: Math.round((paperWidthMm * 96) / 25.4) + 20,
        height: 600,
        webPreferences: {
          contextIsolation: true,
          nodeIntegration: false,
          sandbox: true,
        },
      });

      const htmlUrl = 'data:text/html;charset=utf-8,' + encodeURIComponent(String(payload.standaloneHtml));
      await printWin.loadURL(htmlUrl);
      await new Promise((r) => setTimeout(r, 80));

      const measuredPx = await printWin.webContents.executeJavaScript(
        '(() => { const el = document.getElementById("printable-receipt-standalone") || document.body; return Math.ceil(el ? el.scrollHeight : 320); })()'
      );
      const exactHeightMm = Math.max(35, Math.ceil((Number(measuredPx || 240) * 25.4) / 96) + bottomFeedMm);
      const widthMicrons = Math.round(paperWidthMm * 1000);
      const heightMicrons = Math.round(exactHeightMm * 1000);
      const isVirtual = verifiedPrinter ? Boolean(verifiedPrinter.isVirtualPdf) : false;

      const printOptions = {
        silent: useSilent && !isVirtual,
        printBackground: false,
        color: false,
        copies,
        margins: { marginType: 'none' },
      };
      if (verifiedPrinter && verifiedPrinter.name) {
        printOptions.deviceName = verifiedPrinter.name;
      }
      if (!isVirtual) {
        printOptions.pageSize = { width: widthMicrons, height: heightMicrons };
      }

      const printResult = await new Promise((resolve) => {
        printWin.webContents.print(printOptions, (success, failureReason) => {
          if (success) {
            resolve({
              success: true,
              status: printOptions.silent ? 'SUBMITTED_TO_PRINTER' : 'STATUS_UNKNOWN',
              hardwareConfirmed: false,
              measuredHeightMm: exactHeightMm,
              message: printOptions.silent
                ? `Submitted to Windows spooler for ${printOptions.deviceName || 'printer'} (${paperWidthMm}x${exactHeightMm}mm).`
                : 'Print dialog completed (physical completion cannot be verified via OS dialog).',
            });
          } else if (failureReason === 'cancelled') {
            resolve({ success: false, status: 'CANCELLED', error: 'Printing cancelled by user.' });
          } else {
            writeDesktopLog('WARN', `Thermal print failure: ${failureReason}`);
            resolve({ success: false, status: 'FAILED', error: failureReason || 'Printer driver error' });
          }
        });
      });
      return printResult;
    } catch (err) {
      writeDesktopLog('WARN', `Offscreen print error: ${err?.message || err}`);
      return { success: false, status: 'FAILED', error: err?.message || 'Offscreen print error' };
    } finally {
      if (printWin && !printWin.isDestroyed()) {
        try { printWin.destroy(); } catch {}
      }
    }
  }

  // Fallback on active window when standaloneHtml was not provided
  return new Promise((resolve) => {
    try {
      const printOpts = {
        silent: false,
        printBackground: false,
        color: false,
        margins: { marginType: 'none' },
      };
      if (verifiedPrinter?.name) printOpts.deviceName = verifiedPrinter.name;
      mainWindow.webContents.print(printOpts, (success, failureReason) => {
        if (!success && failureReason !== 'cancelled') {
          writeDesktopLog('WARN', `Thermal print failure: ${failureReason}`);
        }
        resolve({
          success: Boolean(success),
          status: success ? 'STATUS_UNKNOWN' : (failureReason === 'cancelled' ? 'CANCELLED' : 'FAILED'),
          error: failureReason || null,
        });
      });
    } catch (err) {
      resolve({ success: false, status: 'FAILED', error: err.message });
    }
  });
});

ipcMain.handle('save-receipt-pdf', async (_event, opts = {}) => {
  if (!mainWindow) return { success: false, error: 'No active window' };
  try {
    const safeInv = String(opts.invoiceNumber || 'Receipt').replace(/[^a-zA-Z0-9_-]/g, '_');
    const receiptsDir = path.join(app.getPath('downloads'), 'Garagem-Receipts');
    fs.mkdirSync(receiptsDir, { recursive: true });
    const outPath = path.join(receiptsDir, `Garagem_${safeInv}_${Date.now()}.pdf`);
    const pdfBuf = await mainWindow.webContents.printToPDF({
      printBackground: true,
      preferCSSPageSize: true,
      margins: { marginType: 'none' },
    });
    fs.writeFileSync(outPath, pdfBuf);
    if (opts.openAfterSave !== false) {
      await shell.openPath(outPath);
    }
    return { success: true, filePath: outPath };
  } catch (err) {
    writeDesktopLog('WARN', `save-receipt-pdf failure: ${err?.message || err}`);
    return { success: false, error: err?.message || 'PDF generation failed' };
  }
});

ipcMain.handle('get-server-url', () => serverUrl);
ipcMain.handle('set-server-url', (event, url) => {
  try {
    const parsed = new URL(String(url || '').trim());
    if (!['http:', 'https:'].includes(parsed.protocol)) {
      return { success: false, error: 'Only http:// and https:// server URLs are allowed' };
    }
    serverUrl = parsed.toString().replace(/\/+$/, '');
    if (mainWindow) mainWindow.loadURL(serverUrl);
    return { success: true, url: serverUrl };
  } catch {
    return { success: false, error: 'Invalid server URL' };
  }
});

if (gotTheLock) {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(async () => {
    Menu.setApplicationMenu(null);
    try {
      await startEmbeddedBackend();
      createWindow();
    } catch (err) {
      writeDesktopLog('ERROR', `Startup error: ${err?.stack || err?.message || err}`);
      dialog.showErrorBox(
        'Garagem Ham Burger POS — Startup Error',
        `Unable to start local server.\n\n${err?.message || err}\n\nSee log at:\n${path.join(app.getPath('userData'), 'logs', 'desktop.log')}`
      );
      app.quit();
    }

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });
}

app.on('before-quit', () => {
  writeDesktopLog('INFO', 'Application before-quit: closing embedded backend');
  if (httpServer) {
    try {
      if (typeof httpServer.closeAllConnections === 'function') {
        httpServer.closeAllConnections();
      }
      httpServer.close();
    } catch (e) {}
    httpServer = null;
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
