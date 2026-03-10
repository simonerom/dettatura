const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('electronAPI', {
  // File ops
  openFile: ()     => ipcRenderer.invoke('file:open'),
  saveFile: (args) => ipcRenderer.invoke('file:save', args),
  saveAs:   (args) => ipcRenderer.invoke('file:saveAs', args),
  platform: process.platform,

  // Whisper (runs in main process)
  transcribe: (args) => ipcRenderer.invoke('whisper:transcribe', args),
  onWhisperReady:    (cb) => ipcRenderer.on('whisper:ready',    () => cb()),
  onWhisperProgress: (cb) => ipcRenderer.on('whisper:progress', (_, data) => cb(data)),
  onWhisperError:    (cb) => ipcRenderer.on('whisper:error',    (_, msg)  => cb(msg)),
})
