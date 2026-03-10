import { useState, useRef, useEffect, useCallback } from 'react'

const SAMPLE_RATE = 16000
const api = window.electronAPI

export default function useWhisper({ onTranscript }) {
  const [modelStatus, setModelStatus] = useState('loading')
  const [isRecording, setIsRecording] = useState(false)
  const [status, setStatus] = useState('Loading AI model…')
  const [downloadProgress, setDownloadProgress] = useState(null)
  const [devices, setDevices] = useState([])
  const [selectedDeviceId, setSelectedDeviceId] = useState(null)

  const mediaRecorderRef = useRef(null)
  const chunksRef = useRef([])
  const streamRef = useRef(null)

  // Load available microphones (requires a quick getUserMedia to unlock device labels)
  useEffect(() => {
    async function loadDevices() {
      try {
        // Request permission first so labels are visible
        const tmp = await navigator.mediaDevices.getUserMedia({ audio: true })
        tmp.getTracks().forEach(t => t.stop())
      } catch (_) {}
      const all = await navigator.mediaDevices.enumerateDevices()
      const mics = all.filter(d => d.kind === 'audioinput')
      setDevices(mics)
    }
    loadDevices()
    navigator.mediaDevices.addEventListener('devicechange', loadDevices)
    return () => navigator.mediaDevices.removeEventListener('devicechange', loadDevices)
  }, [])

  // Listen to main-process Whisper events
  useEffect(() => {
    api.onWhisperReady(() => {
      setModelStatus('ready')
      setDownloadProgress(null)
      setStatus('Ready — click the mic or press Space to dictate')
    })

    api.onWhisperProgress((data) => {
      setDownloadProgress(data)
      if (data.percent < 100) {
        setStatus(
          data.mb && data.total
            ? `Downloading model… ${data.percent}% (${data.mb} / ${data.total} MB)`
            : 'Downloading model…'
        )
      } else {
        setStatus('Loading model into memory…')
      }
    })

    api.onWhisperError((msg) => {
      setModelStatus('error')
      setDownloadProgress(null)
      setStatus(`Error: ${msg}`)
    })
  }, [])

  const toggleRecording = useCallback(async () => {
    if (isRecording) {
      // Stop → triggers onstop → transcribe
      mediaRecorderRef.current?.stop()
      streamRef.current?.getTracks().forEach(t => t.stop())
      setIsRecording(false)
      setStatus('Transcribing…')
    } else {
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
          try {
            const blob = new Blob(chunksRef.current, { type: 'audio/webm' })
            const arrayBuffer = await blob.arrayBuffer()
            const audioCtx = new AudioContext({ sampleRate: SAMPLE_RATE })
            const decoded = await audioCtx.decodeAudioData(arrayBuffer)
            const float32 = decoded.getChannelData(0)
            audioCtx.close()

            // Send samples as plain Array (structured clone doesn't transfer Float32Array via IPC)
            const result = await api.transcribe({
              samples: Array.from(float32),
              sampleRate: SAMPLE_RATE,
            })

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
    }
  }, [isRecording, onTranscript, selectedDeviceId])

  // Space bar shortcut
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
