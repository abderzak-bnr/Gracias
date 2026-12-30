const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('graciasPOS', Object.freeze({
  isElectron: true,
  getPrinters: () => ipcRenderer.invoke('gracias:get-printers'),
  getConfig: () => ipcRenderer.invoke('gracias:get-config'),
  saveConfig: (partial) => {
    if (typeof partial !== 'object' || partial === null || Array.isArray(partial)) {
      return Promise.reject(new Error('Invalid config payload'));
    }
    return ipcRenderer.invoke('gracias:save-config', partial);
  },
  printThermal: (payload) => {
    if (typeof payload !== 'object' || payload === null || Array.isArray(payload)) {
      return Promise.reject(new Error('Invalid print payload'));
    }
    return ipcRenderer.invoke('gracias:print-thermal', payload);
  },
  printTest: (paperWidth) =>
    ipcRenderer.invoke('gracias:print-test', paperWidth),
  getAppVersion: () => ipcRenderer.invoke('gracias:get-app-version'),
}));
