const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('electronAPI', {
  openFile:        ()               => ipcRenderer.invoke('file:open'),
  saveFile:        (args)           => ipcRenderer.invoke('file:save', args),
  saveAs:          (args)           => ipcRenderer.invoke('file:saveAs', args),
  openExternal:    (url)            => ipcRenderer.invoke('shell:openExternal', url),
  platform:        process.platform,
})
