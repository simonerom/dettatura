const { app, BrowserWindow, ipcMain, dialog, session } = require('electron')
const path = require('path')
const fs   = require('fs')

const isDev = process.env.NODE_ENV === 'development'
let mainWin = null

// ── Groq ──────────────────────────────────────────────────────────────────────
let groqClient = null

function getGroq() {
  if (groqClient) return groqClient
  const key = readConfig().groqKey
  if (!key) return null
  const { Groq } = require('groq-sdk')
  groqClient = new Groq({ apiKey: key })
  return groqClient
}

// ── API key persistence ───────────────────────────────────────────────────────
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

// ── Gladia streaming session ──────────────────────────────────────────────────
let dgConnection = null

async function startGladia(apiKey, language) {
  const https = require('https')
  const { WebSocket } = require('ws')

  const initBody = JSON.stringify({
    encoding: 'wav/pcm',
    sample_rate: 16000,
    bit_depth: 16,
    channels: 1,
    ...(language && language !== 'multi' ? { language } : {}),
  })

  const wsUrl = await new Promise((resolve, reject) => {
    const req = https.request({
      hostname: 'api.gladia.io',
      path: '/v2/live',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Gladia-Key': apiKey,
      },
    }, (res) => {
      let body = ''
      res.on('data', d => body += d)
      res.on('end', () => {
        if (res.statusCode !== 201 && res.statusCode !== 200) {
          return reject(new Error(`Gladia init failed: ${res.statusCode} ${body}`))
        }
        try { resolve(JSON.parse(body).url) }
        catch { reject(new Error('Invalid Gladia response: ' + body)) }
      })
    })
    req.on('error', reject)
    req.write(initBody)
    req.end()
  })

  return new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl)

    ws.on('open', () => {
      dgConnection = ws
      mainWin?.webContents.send('deepgram:ready')
      resolve(ws)
    })

    ws.on('message', (raw) => {
      try {
        const data = JSON.parse(raw.toString())
        if (data.type !== 'transcript') return
        const text = (data?.data?.utterance?.text ?? '').trim()
        if (!text) return
        mainWin?.webContents.send('deepgram:transcript', { text, isFinal: true })
      } catch {}
    })

    ws.on('error', (err) => {
      console.error('[Gladia WS error]', err.message)
      mainWin?.webContents.send('deepgram:error', err.message)
      dgConnection = null
      reject(err)
    })

    ws.on('close', (code, reason) => {
      console.log('[Gladia WS close]', code, reason.toString())
      mainWin?.webContents.send('deepgram:closed')
      dgConnection = null
    })

    setTimeout(() => { if (!dgConnection) reject(new Error('Connection timeout')) }, 8000)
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
  writeConfig({ ...readConfig(), ...data })
  if (data.groqKey) groqClient = null
  return true
})

// ── IPC: Groq test ────────────────────────────────────────────────────────────
ipcMain.handle('groq:test', async (_, key) => {
  if (!key) return { ok: false, error: 'No key provided' }
  try {
    const { Groq } = require('groq-sdk')
    const client = new Groq({ apiKey: key })
    await client.chat.completions.create({
      model: 'llama-3.1-8b-instant',
      max_tokens: 1,
      messages: [{ role: 'user', content: 'hi' }],
    })
    return { ok: true }
  } catch (err) {
    return { ok: false, error: err.status === 401 ? 'Invalid API key' : err.message }
  }
})

// ── IPC: Groq improve (manual, full text) ─────────────────────────────────────
ipcMain.handle('groq:improve', async (_, text) => {
  if (!text?.trim()) return { ok: false, error: 'No text' }
  const groq = getGroq()
  if (!groq) return { ok: false, error: 'No Groq key configured' }
  try {
    const chat = await groq.chat.completions.create({
      model: 'llama-3.3-70b-versatile',
      temperature: 0,
      max_tokens: 4096,
      messages: [
        {
          role: 'system',
          content: `You are a transcription corrector. The input is raw speech-to-text output. Fix homophones, punctuation, capitalization, and remove duplicate words caused by recognition errors. Do NOT rephrase, summarize, add or remove content. Preserve the speaker's exact words and meaning. Output ONLY the corrected text.`,
        },
        { role: 'user', content: text },
      ],
    })
    const corrected = chat.choices[0]?.message?.content?.trim()
    if (!corrected) return { ok: false, error: 'Empty response' }
    return { ok: true, text: corrected }
  } catch (err) {
    console.error('[Groq improve]', err.message)
    if (err.status === 401) mainWin?.webContents.send('groq:error', 'invalid_key')
    return { ok: false, error: err.message }
  }
})

// ── IPC: Deepgram ─────────────────────────────────────────────────────────────
ipcMain.handle('deepgram:start', async (_, { language }) => {
  const cfg = readConfig()
  const key = cfg.deepgramKey
  if (!key) return { error: 'No API key saved. Click "⚙ API Key" to add one.' }
  try {
    if (dgConnection) {
      try { dgConnection.close() } catch {}
      dgConnection = null
    }
    await startGladia(key, language)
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
