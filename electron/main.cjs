const { app, BrowserWindow, ipcMain, dialog, session } = require('electron')
const path = require('path')
const fs = require('fs')

const isDev = process.env.NODE_ENV === 'development'

function createWindow() {
  // Grant microphone permission automatically
  session.defaultSession.setPermissionRequestHandler((webContents, permission, callback) => {
    if (permission === 'media') return callback(true)
    callback(false)
  })

  session.defaultSession.setPermissionCheckHandler((webContents, permission) => {
    if (permission === 'media') return true
    return false
  })

  // Set COOP/COEP only for local requests (needed for SharedArrayBuffer in WASM)
  // but leave external requests (HuggingFace CDN) untouched
  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    const isLocal = details.url.startsWith('http://localhost') ||
                    details.url.startsWith('file://')
    if (isLocal) {
      callback({
        responseHeaders: {
          ...details.responseHeaders,
          'Cross-Origin-Opener-Policy':   ['same-origin'],
          'Cross-Origin-Embedder-Policy': ['credentialless'],
        },
      })
    } else {
      callback({ responseHeaders: details.responseHeaders })
    }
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

// ── IPC: file operations ─────────────────────────────────────────────────────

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
