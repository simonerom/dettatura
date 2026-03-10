import { useState, useRef, useEffect, useCallback } from 'react'

const api = window.electronAPI
const SAMPLE_RATE = 16000

export default function useDeepgram({ onFinal, onInterim, apiKey, language }) {
  const [isRecording, setIsRecording]   = useState(false)
  const [status, setStatus]             = useState('Ready')
  const [dgReady, setDgReady]           = useState(false)

  const streamRef       = useRef(null)
  const processorRef    = useRef(null)
  const audioCtxRef     = useRef(null)
  const isRecordingRef  = useRef(false)
  const interimRef      = useRef('')
  // Always-fresh refs so callbacks don't capture stale values
  const apiKeyRef       = useRef(apiKey)
  const languageRef     = useRef(language)
  useEffect(() => { apiKeyRef.current = apiKey },   [apiKey])
  useEffect(() => { languageRef.current = language }, [language])

  // ── Listen to Deepgram events from main process ───────────────────────────
  useEffect(() => {
    api.onDgReady(() => {
      setDgReady(true)
      setStatus('Listening… speak now')
    })

    api.onDgTranscript(({ text, isFinal, speechFinal }) => {
      if (!text) return
      if (isFinal) {
        // Replace interim with final
        if (interimRef.current) onInterim('')
        interimRef.current = ''
        onFinal(text)
      } else {
        interimRef.current = text
        onInterim(text)
      }
    })

    api.onDgError((msg) => {
      setStatus(`Deepgram error: ${msg}`)
      stopRecording()
    })

    api.onDgClosed(() => {
      if (isRecordingRef.current) setStatus('Connection closed — click mic to reconnect')
      setIsRecording(false)
      isRecordingRef.current = false
    })
  }, [])

  // ── Start ─────────────────────────────────────────────────────────────────
  const startRecording = useCallback(async (deviceId) => {
    const key = apiKeyRef.current
    const lang = languageRef.current
    if (!key) { setStatus('No API key — click ⚙ to set your Deepgram key'); return }

    setStatus('Connecting…')
    setDgReady(false)

    // 1. Open Deepgram WebSocket
    const res = await api.dgStart({ apiKey: key, language: lang || 'multi' })
    if (res.error) { setStatus(`Error: ${res.error}`); return }

    // 2. Open microphone
    try {
      const constraints = deviceId ? { audio: { deviceId: { exact: deviceId } } } : { audio: true }
      const stream = await navigator.mediaDevices.getUserMedia(constraints)
      streamRef.current = stream

      // 3. ScriptProcessor to capture raw PCM → send to main
      const audioCtx = new AudioContext({ sampleRate: SAMPLE_RATE })
      audioCtxRef.current = audioCtx
      const source = audioCtx.createMediaStreamSource(stream)
      const processor = audioCtx.createScriptProcessor(4096, 1, 1)

      processor.onaudioprocess = (e) => {
        if (!isRecordingRef.current) return
        const float32 = e.inputBuffer.getChannelData(0)
        // Convert float32 → int16 PCM
        const int16 = new Int16Array(float32.length)
        for (let i = 0; i < float32.length; i++) {
          int16[i] = Math.max(-32768, Math.min(32767, float32[i] * 32768))
        }
        api.dgSendAudio(int16.buffer)
      }

      source.connect(processor)
      processor.connect(audioCtx.destination)
      processorRef.current = processor

      isRecordingRef.current = true
      setIsRecording(true)
    } catch (err) {
      setStatus(`Microphone error: ${err.message}`)
      api.dgStop()
    }
  }, [apiKey, language])

  // ── Stop ──────────────────────────────────────────────────────────────────
  const stopRecording = useCallback(() => {
    isRecordingRef.current = false

    processorRef.current?.disconnect()
    processorRef.current = null
    audioCtxRef.current?.close()
    audioCtxRef.current = null
    streamRef.current?.getTracks().forEach(t => t.stop())
    streamRef.current = null

    api.dgStop()
    onInterim('')
    interimRef.current = ''
    setIsRecording(false)
    setDgReady(false)
    setStatus('Ready')
  }, [onInterim])

  // ── Toggle ────────────────────────────────────────────────────────────────
  const toggleRecording = useCallback((deviceId) => {
    if (isRecordingRef.current) stopRecording()
    else startRecording(deviceId)
  }, [startRecording, stopRecording])

  return { isRecording, status, toggleRecording, stopRecording }
}
