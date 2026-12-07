const { contextBridge, ipcRenderer, webUtils } = require('electron');

contextBridge.exposeInMainWorld('desktop', {
  startVideo: file => ipcRenderer.invoke('video:start', webUtils.getPathForFile(file)),
  readVideoFrame: () => ipcRenderer.invoke('video:frame'),
  saveVideoFrame: (bytes, removed) => ipcRenderer.invoke('video:put', bytes, removed),
  finishVideo: () => ipcRenderer.invoke('video:finish'),
  cleanupVideo: () => ipcRenderer.invoke('video:cleanup'),
  getSettings: () => ipcRenderer.invoke('settings:get'),
  chooseOutputDirectory: () => ipcRenderer.invoke('output:choose'),
  readImage: token => ipcRenderer.invoke('output:read', token),
  openOutputDirectory: () => ipcRenderer.invoke('output:open'),
  emptyOutputDirectory: () => ipcRenderer.invoke('output:empty'),
  saveImage: (name, bytes, converted) => ipcRenderer.invoke('output:save', name, bytes, converted),
});
