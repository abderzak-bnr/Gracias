const { contextBridge, ipcRenderer } = require('electron');

const storageApi = Object.freeze({
  read: (key) => {
    if (typeof key !== 'string' || !key) {
      return Promise.reject(new Error('Invalid storage key'));
    }
    return ipcRenderer.invoke('storage:read', key);
  },
  write: (key, data) => {
    if (typeof key !== 'string' || !key) {
      return Promise.reject(new Error('Invalid storage key'));
    }
    return ipcRenderer.invoke('storage:write', key, data);
  },
});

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
  storage: storageApi,
  storageRead: storageApi.read,
  storageWrite: storageApi.write,
}));
