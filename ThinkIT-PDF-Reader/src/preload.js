const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('thinkit', {
  openPdf: () => ipcRenderer.invoke('pdf:open'),
  savePdf: (payload) => ipcRenderer.invoke('pdf:save', payload),
  openExternal: (url) => ipcRenderer.invoke('app:open-external', url),
  inspectPdf: (filePath) => ipcRenderer.invoke('pdf:engine-inspect', filePath)
});