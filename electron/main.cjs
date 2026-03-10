const { app, BrowserWindow, ipcMain, dialog, session } = require('electron')
const path = require('path')
const fs   = require('fs')

const isDev = process.env.NODE_ENV === 'development'
let mainWin = null

// ── API key persistence ───────────────────────────────────────────────────────
// Use app.getPath lazily so it works in both dev (Electron) and prod
function getConfigPath() {
  return path.join(app.getPath('userData'), 'config.json')
}

function readConfig() {
  try { return JSON.parse(fs.readFileSync(getConfigPath(), 'utf-8')) } catch { return {} }
}
function writeConfig(data) {
  const p = getConfigPath()
  fs.mkdirSync(path.dirname(p), { recursive: true })
  fs.writeFileSync(p, JSON.stringify(data, null, 2), 'utf-8')
}

// ── Deepgram streaming session ────────────────────────────────────────────────
let dgConnection = null

async function startDeepgram(apiKey, language) {
  const { WebSocket } = require('ws')

  const lang = (language && language !== 'multi') ? `&language=${language}` : ''
  const url = `wss://api.deepgram.com/v1/listen?model=nova-2&encoding=linear16&sample_rate=16000&channels=1&interim_results=true&smart_format=true&punctuate=true${lang}`

  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url, { headers: { Authorization: `Token ${apiKey}` } })

    ws.on('open', () => {
      dgConnection = ws
      mainWin?.webContents.send('deepgram:ready')
      resolve(ws)
    })

    ws.on('message', (raw) => {
      try {
        const data = JSON.parse(raw.toString())
        const alt = data?.channel?.alternatives?.[0]
        if (!alt) return
        const text    = alt.transcript
        const isFinal = data.is_final
        if (text) {
          mainWin?.webContents.send('deepgram:transcript', { text, isFinal })
        }
      } catch {}
    })

    ws.on('error', (err) => {
      console.error('[Deepgram WS error]', err.message)
      mainWin?.webContents.send('deepgram:error', err.message)
      dgConnection = null
      reject(err)
    })

    ws.on('close', (code, reason) => {
      console.log('[Deepgram WS close]', code, reason.toString())
      mainWin?.webContents.send('deepgram:closed')
      dgConnection = null
    })

    // Reject if no open within 5s
    setTimeout(() => { if (!dgConnection) reject(new Error('Connection timeout')) }, 5000)
  })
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
  } else {
    win.loadFile(path.join(__dirname, '../dist/index.html'))
  }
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

// ── IPC: config ───────────────────────────────────────────────────────────────
ipcMain.handle('config:get', () => readConfig())
ipcMain.handle('config:set', (_, data) => {
  console.log('[config:set] received:', JSON.stringify(data).slice(0, 60))
  writeConfig({ ...readConfig(), ...data })
  console.log('[config:set] saved to:', getConfigPath())
  return true
})

// ── IPC: Deepgram ─────────────────────────────────────────────────────────────
ipcMain.handle('deepgram:start', async (_, { language }) => {
  const configPath = getConfigPath()
  const cfg = readConfig()
  const key = cfg.deepgramKey
  console.log('[deepgram:start] config path:', configPath)
  console.log('[deepgram:start] key:', key ? key.slice(0, 8) + '…' : 'MISSING')
  if (!key) return { error: 'No API key saved. Click "⚙ API Key" to add one.' }
  try {
    if (dgConnection) {
      try { dgConnection.close() } catch {}
      dgConnection = null
    }
    await startDeepgram(key, language)
    return { ok: true }
  } catch (err) {
    return { error: String(err) }
  }
})

ipcMain.handle('deepgram:stop', () => {
  if (dgConnection) {
    try { dgConnection.close() } catch {}
    dgConnection = null
  }
})

ipcMain.on('deepgram:audio', (_, buffer) => {
  if (dgConnection && dgConnection.readyState === 1 /* OPEN */) {
    try { dgConnection.send(Buffer.from(buffer)) } catch (e) { console.error('[audio send]', e) }
  }
})

// ── IPC: file operations ──────────────────────────────────────────────────────
ipcMain.handle('file:open', async () => {
  const { canceled, filePaths } = await dialog.showOpenDialog({
    filters: [{ name: 'Text Files', extensions: ['txt', 'md'] }],
    properties: ['openFile'],
  })
  if (canceled || !filePaths.length) return null
  return { path: filePaths[0], content: fs.readFileSync(filePaths[0], 'utf-8') }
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
