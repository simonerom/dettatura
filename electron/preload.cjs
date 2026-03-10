const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('electronAPI', {
  platform: process.platform,

  // Config
  getConfig: ()      => ipcRenderer.invoke('config:get'),
  setConfig: (data)  => ipcRenderer.invoke('config:set', data),

  // File ops
  openFile: ()       => ipcRenderer.invoke('file:open'),
  saveFile: (args)   => ipcRenderer.invoke('file:save', args),
  saveAs:   (args)   => ipcRenderer.invoke('file:saveAs', args),

  // Deepgram
  dgStart:  (lang)   => ipcRenderer.invoke('deepgram:start', { language: lang }),
  dgStop:   ()       => ipcRenderer.invoke('deepgram:stop'),
  dgSendAudio: (buf) => ipcRenderer.send('deepgram:audio', buf),

  onDgReady:      (cb) => ipcRenderer.on('deepgram:ready',      ()        => cb()),
  onDgTranscript: (cb) => ipcRenderer.on('deepgram:transcript', (_, data) => cb(data)),
  onDgError:      (cb) => ipcRenderer.on('deepgram:error',      (_, msg)  => cb(msg)),
  onDgClosed:     (cb) => ipcRenderer.on('deepgram:closed',     ()        => cb()),
})
