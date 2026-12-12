const { contextBridge, ipcRenderer } = require('electron');
const pending = [];
let commandListener;
ipcRenderer.on('command', (_, command) => { if (commandListener) commandListener(command); else pending.push(command); });
contextBridge.exposeInMainWorld('desktop', {
  open: () => ipcRenderer.invoke('open'),
  openPath: () => ipcRenderer.invoke('open-path'),
  save: data => ipcRenderer.invoke('save', data),
  confirmUnsaved: () => ipcRenderer.invoke('confirm-unsaved'),
  error: message => ipcRenderer.invoke('error', message),
  setTitle: data => ipcRenderer.invoke('set-title', data),
  closeApproved: () => ipcRenderer.invoke('close-approved'),
  onCommand: callback => { commandListener = callback; for (const command of pending.splice(0)) callback(command); }
});
