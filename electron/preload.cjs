const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('graciasPOS', {
  isElectron: true,
  getPrinters: () => ipcRenderer.invoke('gracias:get-printers'),
  getConfig: () => ipcRenderer.invoke('gracias:get-config'),
  saveConfig: (partial) => ipcRenderer.invoke('gracias:save-config', partial),
  printThermal: (payload) =>
    ipcRenderer.invoke('gracias:print-thermal', payload),
  printTest: (paperWidth) =>
    ipcRenderer.invoke('gracias:print-test', paperWidth),
  getAppVersion: () => ipcRenderer.invoke('gracias:get-app-version'),
});
