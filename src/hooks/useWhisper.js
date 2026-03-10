import { useState, useRef, useEffect, useCallback } from 'react'

const MODEL = 'Xenova/whisper-base'
const SAMPLE_RATE = 16000

export default function useWhisper({ onTranscript }) {
  const [modelStatus, setModelStatus] = useState('idle') // idle | loading | ready | error
  const [isRecording, setIsRecording] = useState(false)
  const [status, setStatus] = useState('Loading AI model…')
  const [downloadProgress, setDownloadProgress] = useState(null) // null | { percent, file, mb, total }

  const workerRef = useRef(null)
  const mediaRecorderRef = useRef(null)
  const chunksRef = useRef([])
  const streamRef = useRef(null)

  useEffect(() => {
    const worker = new Worker(
      new URL('../workers/whisper.worker.js', import.meta.url),
      { type: 'module' }
    )
    workerRef.current = worker

    worker.onmessage = (e) => {
      const { type, text, message, file, percent, mb, total } = e.data
      switch (type) {
        case 'loading':
          setModelStatus('loading')
          setStatus('Downloading model (first run only)…')
          break
        case 'progress':
          setDownloadProgress({ percent, file: file?.split('/').pop(), mb, total })
          if (percent < 100) {
            setStatus(
              mb && total !== '?'
                ? `Downloading model… ${percent}% (${mb} / ${total} MB)`
                : `Downloading model…`
            )
          } else {
            setStatus('Loading model into memory…')
          }
          break
        case 'ready':
          setModelStatus('ready')
          setDownloadProgress(null)
          setStatus('Ready — click the mic or press Space to dictate')
          break
        case 'transcribing':
          setStatus('Transcribing…')
          break
        case 'result':
          if (text) onTranscript(text)
          setStatus('Done — click the mic to dictate again')
          break
        case 'error':
          console.error('[Whisper worker error]', message)
          setModelStatus('error')
          setDownloadProgress(null)
          setStatus(`Error: ${message}`)
          break
      }
    }

    worker.postMessage({ type: 'load', model: MODEL })
    return () => worker.terminate()
  }, [])

  const toggleRecording = useCallback(async () => {
    if (isRecording) {
      mediaRecorderRef.current?.stop()
      streamRef.current?.getTracks().forEach(t => t.stop())
      setIsRecording(false)
      setStatus('Transcribing…')
    } else {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
        streamRef.current = stream
        chunksRef.current = []

        const recorder = new MediaRecorder(stream)
        mediaRecorderRef.current = recorder

        recorder.ondataavailable = (e) => {
          if (e.data.size > 0) chunksRef.current.push(e.data)
        }

        recorder.onstop = async () => {
          const blob = new Blob(chunksRef.current, { type: 'audio/webm' })
          const arrayBuffer = await blob.arrayBuffer()
          const audioCtx = new AudioContext({ sampleRate: SAMPLE_RATE })
          const decoded = await audioCtx.decodeAudioData(arrayBuffer)
          const float32 = decoded.getChannelData(0)
          workerRef.current?.postMessage({ type: 'transcribe', audio: float32 }, [float32.buffer])
          audioCtx.close()
        }

        recorder.start()
        setIsRecording(true)
        setStatus('Listening… speak now')
      } catch (err) {
        setStatus(`Microphone error: ${err.message}`)
      }
    }
  }, [isRecording])

  // Space bar shortcut (only when textarea is not focused)
  useEffect(() => {
    const handler = (e) => {
      if (e.code === 'Space' && e.target.tagName !== 'TEXTAREA' && modelStatus === 'ready') {
        e.preventDefault()
        toggleRecording()
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [toggleRecording, modelStatus])

  return {
    modelStatus,
    modelName: MODEL.split('/')[1],
    isRecording,
    toggleRecording,
    status,
    downloadProgress,
  }
}
