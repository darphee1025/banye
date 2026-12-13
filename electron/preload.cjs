const { contextBridge, ipcRenderer } = require('electron');
const pending = [];
let commandListener;
ipcRenderer.on('command', (_, command) => { if (commandListener) commandListener(command); else pending.push(command); });
contextBridge.exposeInMainWorld('desktop', {
  open: () => ipcRenderer.invoke('open'),
  checkUpdates: () => ipcRenderer.invoke('check-updates'),
  followLink: data => ipcRenderer.invoke('follow-link', data),
  recentList: () => ipcRenderer.invoke('recent-list'),
  recentOpen: filePath => ipcRenderer.invoke('recent-open', filePath),
  openPath: () => ipcRenderer.invoke('open-path'),
  save: data => ipcRenderer.invoke('save', data),
  confirmUnsaved: name => ipcRenderer.invoke('confirm-unsaved', name),
  error: message => ipcRenderer.invoke('error', message),
  setTitle: data => ipcRenderer.invoke('set-title', data),
  closeApproved: () => ipcRenderer.invoke('close-approved'),
  onCommand: callback => { commandListener = callback; for (const command of pending.splice(0)) callback(command); }
});
