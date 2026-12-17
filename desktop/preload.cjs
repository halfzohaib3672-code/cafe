const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('desktopAPI', {
  isElectron: true,
  platform: process.platform,

  // Thermal Receipt Printing, Raw ESC/POS & Exact-Size PDF IPC
  printReceipt: (receiptPayload) => ipcRenderer.invoke('print-receipt', receiptPayload),
  printRawEscPos: (rawPayload) => ipcRenderer.invoke('print-raw-escpos', rawPayload),
  saveReceiptPdf: (opts) => ipcRenderer.invoke('save-receipt-pdf', opts),
  getPrinters: () => ipcRenderer.invoke('get-printers'),

  // Server Info
  getServerUrl: () => ipcRenderer.invoke('get-server-url'),
  setServerUrl: (url) => ipcRenderer.invoke('set-server-url', url),
});
