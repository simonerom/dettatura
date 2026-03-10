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
  console.log('[startDeepgram] key passed in:', apiKey ? apiKey.slice(0,8)+'…' : 'EMPTY/UNDEFINED')
  const sdk = require('@deepgram/sdk')
  const client = new sdk.DeepgramClient(apiKey)

  const conn = await client.listen.v1.connect({
    model:           'nova-3',
    language:        language || 'multi',
    smart_format:    true,
    interim_results: true,
    punctuate:       true,
    encoding:        'linear16',
    sample_rate:     16000,
    channels:        1,
  })

  conn.on('open', () => {
    mainWin?.webContents.send('deepgram:ready')
  })

  conn.on('message', (data) => {
    // data is the parsed JSON object from Deepgram
    const alt = data?.channel?.alternatives?.[0]
    if (!alt) return
    const text    = alt.transcript
    const isFinal = data.is_final
    const speech  = data.speech_final
    if (text) {
      mainWin?.webContents.send('deepgram:transcript', { text, isFinal, speechFinal: speech })
    }
  })

  conn.on('error', (err) => {
    console.error('[Deepgram]', err)
    mainWin?.webContents.send('deepgram:error', String(err))
  })

  conn.on('close', () => {
    mainWin?.webContents.send('deepgram:closed')
    dgConnection = null
  })

  dgConnection = conn
  return conn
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

// Renderer sends raw PCM chunks here
ipcMain.on('deepgram:audio', (_, buffer) => {
  if (dgConnection) {
    try { dgConnection.sendMedia(Buffer.from(buffer)) } catch (e) { console.error('[audio send]', e) }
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
