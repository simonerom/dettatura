import { useState, useRef, useEffect } from 'react'
import Editor from './components/Editor'
import Toolbar from './components/Toolbar'
import StatusBar from './components/StatusBar'
import ApiKeySetup from './components/ApiKeySetup'
import useDeepgram from './hooks/useDeepgram'
import useFileOps from './hooks/useFileOps'
import './App.css'

const api = window.electronAPI

export default function App() {
  const [content, setContent]       = useState('')
  const [interimText, setInterimText] = useState('')
  const [apiKey, setApiKey]         = useState(null)   // null = not loaded yet
  const [groqKey, setGroqKey]       = useState('')
  const [showSettings, setShowSettings] = useState(false)
  const [groqKeyInvalid, setGroqKeyInvalid] = useState(false)
  const [improving, setImproving]   = useState(false)
  const [language, setLanguage]     = useState('multi')
  const [devices, setDevices]       = useState([])
  const [selectedDeviceId, setSelectedDeviceId] = useState(null)

  const editorRef    = useRef(null)
  const cursorRef    = useRef(0)
  const interimStartRef = useRef(null)

  // ── Load config ────────────────────────────────────────────────────────────
  useEffect(() => {
    api.getConfig().then(async cfg => {
      setApiKey(cfg.deepgramKey || '')
      setGroqKey(cfg.groqKey || '')
      if (cfg.groqKey) {
        const res = await api.testGroqKey(cfg.groqKey)
        if (!res.ok) setGroqKeyInvalid(true)
      }
    })
  }, [])

  // ── Groq error (from IPC) ──────────────────────────────────────────────────
  useEffect(() => {
    api.onGroqError((code) => {
      if (code === 'invalid_key') setGroqKeyInvalid(true)
    })
  }, [])

  // ── Enumerate microphones ──────────────────────────────────────────────────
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

  // ── Deepgram ───────────────────────────────────────────────────────────────
  const { isRecording, status, toggleRecording } = useDeepgram({
    apiKey,
    language,
    onFinal:   insertFinalText,
    onInterim: handleInterim,
  })

  function handleInterim(text) {
    setInterimText(text)
    if (!text) interimStartRef.current = null
  }

  function insertFinalText(text) {
    setInterimText('')
    interimStartRef.current = null

    setContent(prev => {
      const pos = cursorRef.current
      const before = prev.slice(0, pos)
      const after  = prev.slice(pos)
      const prefix = before.length > 0 && !before.endsWith(' ') && !before.endsWith('\n') ? ' ' : ''
      const inserted = prefix + text
      cursorRef.current = pos + inserted.length
      return before + inserted + after
    })

    requestAnimationFrame(() => {
      if (!editorRef.current) return
      editorRef.current.selectionStart = cursorRef.current
      editorRef.current.selectionEnd   = cursorRef.current
    })
  }

  useEffect(() => {
    if (!isRecording) {
      setInterimText('')
      interimStartRef.current = null
      if (editorRef.current) cursorRef.current = editorRef.current.selectionStart
    } else {
      if (editorRef.current) cursorRef.current = editorRef.current.selectionStart
    }
  }, [isRecording])

  // ── Groq improve ───────────────────────────────────────────────────────────
  async function handleImprove() {
    if (!content.trim() || improving) return
    setImproving(true)
    const res = await api.groqImprove(content)
    setImproving(false)
    if (res.ok) {
      setContent(res.text)
      cursorRef.current = res.text.length
    }
  }

  // ── File ops ───────────────────────────────────────────────────────────────
  const { openFile, saveFile, saveAs } = useFileOps({ content, setContent })

  useEffect(() => {
    const handler = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 's') { e.preventDefault(); saveFile() }
      if ((e.metaKey || e.ctrlKey) && e.key === 'o') { e.preventDefault(); openFile() }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [saveFile, openFile])

  // Space shortcut
  useEffect(() => {
    const handler = (e) => {
      if (e.code === 'Space' && e.target.tagName !== 'TEXTAREA' && apiKey) {
        e.preventDefault()
        toggleRecording(selectedDeviceId)
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [toggleRecording, selectedDeviceId, apiKey])

  const handleEditorChange = (val) => {
    setContent(val)
    if (editorRef.current) cursorRef.current = editorRef.current.selectionStart
  }

  const handleSaveKey = async ({ gladiaKey, groqKey: gk }) => {
    await api.setConfig({ deepgramKey: gladiaKey, groqKey: gk })
    setApiKey(gladiaKey)
    setGroqKey(gk)
    setGroqKeyInvalid(false)
    setShowSettings(false)
  }

  const wordCount = content.trim() ? content.trim().split(/\s+/).length : 0

  // ── Render ─────────────────────────────────────────────────────────────────
  if (apiKey === null) return null

  if (!apiKey || showSettings) return (
    <ApiKeySetup
      key={apiKey || 'setup'}
      onSave={handleSaveKey}
      existingGladiaKey={apiKey || ''}
      existingGroqKey={groqKey}
      onCancel={apiKey ? () => setShowSettings(false) : null}
    />
  )

  return (
    <div className="app">
      <Toolbar onOpen={openFile} onSave={saveFile} onSaveAs={saveAs} onChangeKey={() => setShowSettings(true)} />
      <Editor
        ref={editorRef}
        value={content}
        onChange={handleEditorChange}
        interimText={interimText}
        cursorPos={cursorRef.current}
      />
      <StatusBar
        status={status}
        isRecording={isRecording}
        onToggleRecording={() => toggleRecording(selectedDeviceId)}
        wordCount={wordCount}
        devices={devices}
        selectedDeviceId={selectedDeviceId}
        onSelectDevice={setSelectedDeviceId}
        language={language}
        onChangeLanguage={setLanguage}
        hasGroqKey={!!groqKey && !groqKeyInvalid}
        groqKeyInvalid={groqKeyInvalid}
        improving={improving}
        onImprove={handleImprove}
      />
    </div>
  )
}
