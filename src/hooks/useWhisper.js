import { useState, useRef, useEffect, useCallback } from 'react'

const SAMPLE_RATE = 16000
const api = window.electronAPI

// Record in overlapping chunks for near-real-time feel.
// Each chunk is CHUNK_MS long; we transcribe as they arrive.
const CHUNK_MS = 5000

export default function useWhisper({ onTranscript }) {
  const [modelStatus, setModelStatus] = useState('loading')
  const [isRecording, setIsRecording] = useState(false)
  const [status, setStatus] = useState('Loading AI model…')
  const [downloadProgress, setDownloadProgress] = useState(null)
  const [devices, setDevices] = useState([])
  const [selectedDeviceId, setSelectedDeviceId] = useState(null)

  const streamRef        = useRef(null)
  const recorderRef      = useRef(null)
  const isRecordingRef   = useRef(false)
  const transcribingRef  = useRef(false)

  // ── Whisper IPC events ──────────────────────────────────────────────────────
  useEffect(() => {
    api.onWhisperReady(() => {
      setModelStatus('ready')
      setDownloadProgress(null)
      setStatus('Ready — click the mic or press Space to dictate')
    })
    api.onWhisperProgress((data) => {
      setDownloadProgress(data)
      setStatus(
        data.percent < 100
          ? `Downloading model… ${data.percent}% (${data.mb} / ${data.total} MB)`
          : 'Loading model into memory…'
      )
    })
    api.onWhisperError((msg) => {
      setModelStatus('error')
      setDownloadProgress(null)
      setStatus(`Error: ${msg}`)
    })
  }, [])

  // ── Enumerate microphones ───────────────────────────────────────────────────
  useEffect(() => {
    async function loadDevices() {
      try {
        const tmp = await navigator.mediaDevices.getUserMedia({ audio: true })
        tmp.getTracks().forEach(t => t.stop())
      } catch (_) {}
      const all = await navigator.mediaDevices.enumerateDevices()
      setDevices(all.filter(d => d.kind === 'audioinput'))
    }
    loadDevices()
    navigator.mediaDevices.addEventListener('devicechange', loadDevices)
    return () => navigator.mediaDevices.removeEventListener('devicechange', loadDevices)
  }, [])

  // ── Transcribe a blob chunk ─────────────────────────────────────────────────
  const transcribeChunk = useCallback(async (blob) => {
    if (!blob.size) return
    transcribingRef.current = true
    try {
      const arrayBuffer = await blob.arrayBuffer()
      const audioCtx = new AudioContext({ sampleRate: SAMPLE_RATE })
      const decoded = await audioCtx.decodeAudioData(arrayBuffer)
      const float32 = decoded.getChannelData(0)
      audioCtx.close()

      const result = await api.transcribe({
        samples: Array.from(float32),
        sampleRate: SAMPLE_RATE,
      })

      if (result?.text) onTranscript(result.text)
    } catch (err) {
      console.error('[transcribeChunk]', err)
    }
    transcribingRef.current = false
  }, [onTranscript])

  // ── Start recording in a loop of short chunks ───────────────────────────────
  const startRecording = useCallback(async () => {
    try {
      const audioConstraints = selectedDeviceId
        ? { deviceId: { exact: selectedDeviceId } }
        : true
      const stream = await navigator.mediaDevices.getUserMedia({ audio: audioConstraints })
      streamRef.current = stream
      isRecordingRef.current = true
      setIsRecording(true)
      setStatus('Listening… speak now')

      const recordChunk = () => {
        if (!isRecordingRef.current) return

        const recorder = new MediaRecorder(stream)
        recorderRef.current = recorder
        const chunks = []

        recorder.ondataavailable = (e) => {
          if (e.data.size > 0) chunks.push(e.data)
        }

        recorder.onstop = () => {
          const blob = new Blob(chunks, { type: 'audio/webm' })
          transcribeChunk(blob)
          // Start next chunk immediately if still recording
          if (isRecordingRef.current) recordChunk()
        }

        recorder.start()
        // Stop this chunk after CHUNK_MS to trigger transcription
        setTimeout(() => {
          if (recorder.state === 'recording') recorder.stop()
        }, CHUNK_MS)
      }

      recordChunk()
    } catch (err) {
      setStatus(`Microphone error: ${err.message}`)
      setIsRecording(false)
      isRecordingRef.current = false
    }
  }, [selectedDeviceId, transcribeChunk])

  // ── Stop recording ──────────────────────────────────────────────────────────
  const stopRecording = useCallback(() => {
    isRecordingRef.current = false
    recorderRef.current?.stop()
    streamRef.current?.getTracks().forEach(t => t.stop())
    streamRef.current = null
    setIsRecording(false)
    setStatus('Ready — click the mic or press Space to dictate')
  }, [])

  // ── Toggle ──────────────────────────────────────────────────────────────────
  const toggleRecording = useCallback(() => {
    if (isRecordingRef.current) {
      stopRecording()
    } else {
      startRecording()
    }
  }, [startRecording, stopRecording])

  // ── Space shortcut ──────────────────────────────────────────────────────────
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
    modelName: 'whisper-base',
    isRecording,
    toggleRecording,
    status,
    downloadProgress,
    devices,
    selectedDeviceId,
    setSelectedDeviceId,
  }
}
