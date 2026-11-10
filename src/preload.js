const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('wordforge', {
  save: (payload) => ipcRenderer.invoke('document:save', payload),
  open: () => ipcRenderer.invoke('document:open'),
  saveRecovery: (html) => ipcRenderer.invoke('recovery:save', html),
  loadRecovery: () => ipcRenderer.invoke('recovery:load'),
  setProofingLanguage: (language) => ipcRenderer.invoke('proofing:set-language', language),
  getInstalledFonts: () => ipcRenderer.invoke('system:list-fonts'),
  printPdf: (html) => ipcRenderer.invoke('document:print-pdf', html),
  showFile: (filePath) => ipcRenderer.invoke('app:show-file', filePath)
});