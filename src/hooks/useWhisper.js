import { useState, useRef, useEffect, useCallback } from 'react'

const SAMPLE_RATE = 16000
const api = window.electronAPI
const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition

export default function useWhisper({ onTranscript, onInterim }) {
  const [modelStatus, setModelStatus] = useState('loading')
  const [isRecording, setIsRecording] = useState(false)
  const [status, setStatus] = useState('Initializing…')
  const [downloadProgress, setDownloadProgress] = useState(null)
  const [devices, setDevices] = useState([])
  const [selectedDeviceId, setSelectedDeviceId] = useState(null)
  const [engine, setEngine] = useState('webspeech') // 'webspeech' | 'whisper'

  const recognitionRef = useRef(null)
  // Whisper fallback refs
  const mediaRecorderRef = useRef(null)
  const chunksRef = useRef([])
  const streamRef = useRef(null)

  // ── Detect which engine to use ──────────────────────────────────────────────
  useEffect(() => {
    if (SpeechRecognition) {
      setEngine('webspeech')
      setModelStatus('ready')
      setStatus('Ready — click the mic or press Space to dictate')
    } else {
      setEngine('whisper')
      // Fall through to Whisper IPC loading below
    }
  }, [])

  // ── Whisper IPC events (fallback) ───────────────────────────────────────────
  useEffect(() => {
    if (!api) return
    api.onWhisperReady(() => {
      if (engine === 'whisper') {
        setModelStatus('ready')
        setDownloadProgress(null)
        setStatus('Ready — click the mic or press Space to dictate')
      }
    })
    api.onWhisperProgress((data) => {
      if (engine === 'whisper') {
        setDownloadProgress(data)
        setStatus(
          data.percent < 100
            ? `Downloading model… ${data.percent}% (${data.mb} / ${data.total} MB)`
            : 'Loading model into memory…'
        )
      }
    })
    api.onWhisperError((msg) => {
      if (engine === 'whisper') {
        setModelStatus('error')
        setDownloadProgress(null)
        setStatus(`Error: ${msg}`)
      }
    })
  }, [engine])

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

  // ── Web Speech API recording ────────────────────────────────────────────────
  const startWebSpeech = useCallback(() => {
    const rec = new SpeechRecognition()
    rec.continuous = true
    rec.interimResults = true
    rec.lang = '' // auto-detect from system language

    rec.onresult = (e) => {
      let interim = ''
      let final = ''
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const t = e.results[i][0].transcript
        if (e.results[i].isFinal) final += t
        else interim += t
      }
      if (final) onTranscript(final)
      if (onInterim) onInterim(interim)
    }

    rec.onerror = (e) => {
      if (e.error === 'not-allowed') {
        setStatus('Microphone access denied')
      } else if (e.error !== 'aborted') {
        setStatus(`Speech error: ${e.error}`)
      }
      setIsRecording(false)
      if (onInterim) onInterim('')
    }

    rec.onend = () => {
      // Auto-restart if still recording (Web Speech stops after silence)
      if (recognitionRef.current === rec && isRecordingRef.current) {
        rec.start()
      } else {
        setIsRecording(false)
        if (onInterim) onInterim('')
        setStatus('Done — click the mic to dictate again')
      }
    }

    rec.start()
    recognitionRef.current = rec
    setIsRecording(true)
    setStatus('Listening… speak now')
  }, [onTranscript, onInterim])

  const stopWebSpeech = useCallback(() => {
    isRecordingRef.current = false
    recognitionRef.current?.stop()
    recognitionRef.current = null
    setIsRecording(false)
    if (onInterim) onInterim('')
    setStatus('Ready — click the mic or press Space to dictate')
  }, [onInterim])

  // Ref to track recording state inside closures
  const isRecordingRef = useRef(false)
  useEffect(() => { isRecordingRef.current = isRecording }, [isRecording])

  // ── Whisper fallback recording ──────────────────────────────────────────────
  const startWhisper = useCallback(async () => {
    try {
      const audioConstraints = selectedDeviceId
        ? { deviceId: { exact: selectedDeviceId } }
        : true
      const stream = await navigator.mediaDevices.getUserMedia({ audio: audioConstraints })
      streamRef.current = stream
      chunksRef.current = []

      const recorder = new MediaRecorder(stream)
      mediaRecorderRef.current = recorder

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data)
      }

      recorder.onstop = async () => {
        setStatus('Transcribing…')
        try {
          const blob = new Blob(chunksRef.current, { type: 'audio/webm' })
          const arrayBuffer = await blob.arrayBuffer()
          const audioCtx = new AudioContext({ sampleRate: SAMPLE_RATE })
          const decoded = await audioCtx.decodeAudioData(arrayBuffer)
          const float32 = decoded.getChannelData(0)
          audioCtx.close()
          const result = await api.transcribe({ samples: Array.from(float32), sampleRate: SAMPLE_RATE })
          if (result.error) {
            setStatus(`Error: ${result.error}`)
          } else {
            if (result.text) onTranscript(result.text)
            setStatus('Done — click the mic to dictate again')
          }
        } catch (err) {
          setStatus(`Error: ${err.message}`)
        }
      }

      recorder.start()
      setIsRecording(true)
      setStatus('Listening… speak now')
    } catch (err) {
      setStatus(`Microphone error: ${err.message}`)
    }
  }, [selectedDeviceId, onTranscript])

  const stopWhisper = useCallback(() => {
    mediaRecorderRef.current?.stop()
    streamRef.current?.getTracks().forEach(t => t.stop())
    setIsRecording(false)
  }, [])

  // ── Toggle ──────────────────────────────────────────────────────────────────
  const toggleRecording = useCallback(async () => {
    if (isRecording) {
      engine === 'webspeech' ? stopWebSpeech() : stopWhisper()
    } else {
      engine === 'webspeech' ? startWebSpeech() : await startWhisper()
    }
  }, [isRecording, engine, startWebSpeech, stopWebSpeech, startWhisper, stopWhisper])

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
    modelName: engine === 'webspeech' ? 'Web Speech' : 'whisper-base',
    isRecording,
    toggleRecording,
    status,
    downloadProgress,
    devices,
    selectedDeviceId,
    setSelectedDeviceId,
    engine,
  }
}
