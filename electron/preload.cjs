const { contextBridge, ipcRenderer } = require('electron')

// Helper: replace any existing listener for a channel (prevents duplicates from StrictMode)
function on(channel, cb) {
  ipcRenderer.removeAllListeners(channel)
  ipcRenderer.on(channel, cb)
}

contextBridge.exposeInMainWorld('electronAPI', {
  platform: process.platform,

  // Config
  getConfig: ()      => ipcRenderer.invoke('config:get'),
  setConfig: (data)  => ipcRenderer.invoke('config:set', data),

  // File ops
  openFile: ()       => ipcRenderer.invoke('file:open'),
  saveFile: (args)   => ipcRenderer.invoke('file:save', args),
  saveAs:   (args)   => ipcRenderer.invoke('file:saveAs', args),

  // Gladia / transcription
  dgStart:     (lang) => ipcRenderer.invoke('deepgram:start', { language: lang }),
  dgStop:      ()     => ipcRenderer.invoke('deepgram:stop'),
  dgSendAudio: (buf)  => ipcRenderer.send('deepgram:audio', buf),

  onDgReady:      (cb) => on('deepgram:ready',      ()        => cb()),
  onDgTranscript: (cb) => on('deepgram:transcript', (_, data) => cb(data)),
  onDgError:      (cb) => on('deepgram:error',      (_, msg)  => cb(msg)),
  onDgClosed:     (cb) => on('deepgram:closed',     ()        => cb()),
})
