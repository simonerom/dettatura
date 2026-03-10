import { pipeline, env } from '@xenova/transformers'

env.allowLocalModels = false
env.useBrowserCache = true

let transcriber = null

async function loadModel(model) {
  self.postMessage({ type: 'loading', model })

  transcriber = await pipeline('automatic-speech-recognition', model, {
    quantized: true,
    progress_callback: (progressInfo) => {
      // progressInfo: { status, name, file, progress, loaded, total }
      if (progressInfo.status === 'downloading') {
        const pct = progressInfo.total > 0
          ? Math.round((progressInfo.loaded / progressInfo.total) * 100)
          : 0
        const mb = (progressInfo.loaded / 1024 / 1024).toFixed(1)
        const total = (progressInfo.total / 1024 / 1024).toFixed(1)
        self.postMessage({
          type: 'progress',
          file: progressInfo.file,
          percent: pct,
          mb,
          total,
        })
      } else if (progressInfo.status === 'initiate') {
        self.postMessage({ type: 'progress', file: progressInfo.file, percent: 0, mb: '0', total: '?' })
      } else if (progressInfo.status === 'done') {
        self.postMessage({ type: 'progress', file: progressInfo.file, percent: 100, mb: null, total: null })
      }
    },
  })

  self.postMessage({ type: 'ready', model })
}

self.onmessage = async (e) => {
  const { type, audio, model } = e.data

  if (type === 'load') {
    try {
      await loadModel(model || 'Xenova/whisper-base')
    } catch (err) {
      self.postMessage({ type: 'error', message: String(err) })
    }
    return
  }

  if (type === 'transcribe') {
    if (!transcriber) {
      self.postMessage({ type: 'error', message: 'Model not loaded yet' })
      return
    }
    try {
      self.postMessage({ type: 'transcribing' })
      const result = await transcriber(audio, { return_timestamps: false })
      self.postMessage({ type: 'result', text: result.text.trim() })
    } catch (err) {
      self.postMessage({ type: 'error', message: String(err) })
    }
  }
}
