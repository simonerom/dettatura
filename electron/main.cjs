const { app, BrowserWindow, ipcMain, dialog, session } = require('electron')
const path = require('path')
const fs = require('fs')

const isDev = process.env.NODE_ENV === 'development'

// ── Whisper in Node.js (main process) ────────────────────────────────────────
// We use dynamic import because @xenova/transformers is ESM-only
let transcriber = null
let modelLoading = false
let mainWin = null

async function loadWhisper() {
  if (transcriber || modelLoading) return
  modelLoading = true
  try {
    const { pipeline, env } = await import('@xenova/transformers')
    env.allowLocalModels = false
    env.useBrowserCache = false
    // Cache models in the app's user data directory
    env.cacheDir = path.join(app.getPath('userData'), 'models')

    transcriber = await pipeline(
      'automatic-speech-recognition',
      'Xenova/whisper-base',
      {
        quantized: true,
        progress_callback: (info) => {
          if (!mainWin) return
          if (info.status === 'downloading') {
            const pct = info.total > 0 ? Math.round((info.loaded / info.total) * 100) : 0
            const mb    = (info.loaded / 1024 / 1024).toFixed(1)
            const total = (info.total  / 1024 / 1024).toFixed(1)
            mainWin.webContents.send('whisper:progress', { percent: pct, mb, total, file: info.file })
          } else if (info.status === 'done') {
            mainWin.webContents.send('whisper:progress', { percent: 100, file: info.file })
          }
        },
      }
    )
    mainWin?.webContents.send('whisper:ready')
  } catch (err) {
    console.error('[Whisper] load error:', err)
    mainWin?.webContents.send('whisper:error', String(err))
  }
  modelLoading = false
}

// ── Window ────────────────────────────────────────────────────────────────────
function createWindow() {
  session.defaultSession.setPermissionRequestHandler((webContents, permission, callback) => {
    callback(permission === 'media')
  })
  session.defaultSession.setPermissionCheckHandler((webContents, permission) => {
    return permission === 'media'
  })

  const win = new BrowserWindow({
    width: 900,
    height: 680,
    minWidth: 640,
    minHeight: 480,
    titleBarStyle: 'hiddenInset',
    backgroundColor: '#F7F3EC',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  })
  mainWin = win

  if (isDev) {
    win.loadURL('http://localhost:5173')
    win.webContents.openDevTools({ mode: 'detach' })
  } else {
    win.loadFile(path.join(__dirname, '../dist/index.html'))
  }

  // Start loading model as soon as window is ready
  win.webContents.once('did-finish-load', () => loadWhisper())
}

app.whenReady().then(() => {
  createWindow()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})

// ── IPC: transcription ────────────────────────────────────────────────────────
ipcMain.handle('whisper:transcribe', async (_, { samples, sampleRate }) => {
  if (!transcriber) return { error: 'Model not loaded' }
  try {
    // samples is a plain Array (serialized from Float32Array over IPC)
    const float32 = new Float32Array(samples)
    const result = await transcriber(float32, {
      return_timestamps: false,
      sampling_rate: sampleRate,
    })
    return { text: result.text.trim() }
  } catch (err) {
    console.error('[Whisper] transcribe error:', err)
    return { error: String(err) }
  }
})

// ── IPC: file operations ──────────────────────────────────────────────────────
ipcMain.handle('file:open', async () => {
  const { canceled, filePaths } = await dialog.showOpenDialog({
    filters: [{ name: 'Text Files', extensions: ['txt', 'md'] }],
    properties: ['openFile'],
  })
  if (canceled || !filePaths.length) return null
  const content = fs.readFileSync(filePaths[0], 'utf-8')
  return { path: filePaths[0], content }
})

ipcMain.handle('file:save', async (_, { filePath, content }) => {
  if (!filePath) return null
  fs.writeFileSync(filePath, content, 'utf-8')
  return filePath
})

ipcMain.handle('file:saveAs', async (_, { content }) => {
  const { canceled, filePath } = await dialog.showSaveDialog({
    defaultPath: 'untitled.txt',
    filters: [{ name: 'Text Files', extensions: ['txt', 'md'] }],
  })
  if (canceled || !filePath) return null
  fs.writeFileSync(filePath, content, 'utf-8')
  return filePath
})
