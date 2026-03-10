import { pipeline } from '@xenova/transformers'

let transcriber = null

async function loadModel(model) {
  self.postMessage({ type: 'loading', model })
  transcriber = await pipeline('automatic-speech-recognition', model, {
    chunk_length_s: 30,
    stride_length_s: 5,
    language: null,        // auto-detect language
    task: 'transcribe',
    quantized: true,       // smaller & faster
  })
  self.postMessage({ type: 'ready', model })
}

self.onmessage = async (e) => {
  const { type, audio, model } = e.data

  if (type === 'load') {
    try {
      await loadModel(model || 'Xenova/whisper-base')
    } catch (err) {
      self.postMessage({ type: 'error', message: err.message })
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
      const result = await transcriber(audio, {
        return_timestamps: false,
      })
      self.postMessage({ type: 'result', text: result.text.trim() })
    } catch (err) {
      self.postMessage({ type: 'error', message: err.message })
    }
  }
}
