import { useState, useRef, useEffect } from 'react'
import Editor from './components/Editor'
import Toolbar from './components/Toolbar'
import StatusBar from './components/StatusBar'
import useWhisper from './hooks/useWhisper'
import useFileOps from './hooks/useFileOps'
import './App.css'

export default function App() {
  const [content, setContent] = useState('')
  const [interimText, setInterimText] = useState('')
  const editorRef = useRef(null)
  // Anchor position where interim text starts (cursor position when mic was clicked)
  const interimAnchorRef = useRef(null)

  const {
    status, modelStatus, isRecording, toggleRecording, modelName, downloadProgress,
    devices, selectedDeviceId, setSelectedDeviceId,
  } = useWhisper({ onTranscript: insertFinalText, onInterim: handleInterim })

  const { openFile, saveFile, saveAs } =
    useFileOps({ content, setContent })

  // Called by Web Speech API with interim (in-progress) text
  function handleInterim(text) {
    setInterimText(text)
    if (!text) interimAnchorRef.current = null
  }

  // Called when a final transcript arrives
  function insertFinalText(text) {
    if (!editorRef.current) return
    const ta = editorRef.current

    // Use the anchor position (where speech started) to replace any interim text
    const anchor = interimAnchorRef.current ?? ta.selectionStart
    if (interimAnchorRef.current === null) interimAnchorRef.current = anchor

    const before = content.slice(0, anchor)
    const after = content.slice(ta.selectionEnd)
    const prefix = before.length > 0 && !before.endsWith(' ') && !before.endsWith('\n') ? ' ' : ''
    const newContent = before + prefix + text + after
    setContent(newContent)
    setInterimText('')

    const newPos = anchor + prefix.length + text.length
    interimAnchorRef.current = newPos

    requestAnimationFrame(() => {
      ta.selectionStart = newPos
      ta.selectionEnd = newPos
      ta.focus()
    })
  }

  // Reset anchor when recording stops
  useEffect(() => {
    if (!isRecording) {
      interimAnchorRef.current = null
      setInterimText('')
    }
  }, [isRecording])

  useEffect(() => {
    const handler = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 's') { e.preventDefault(); saveFile() }
      if ((e.metaKey || e.ctrlKey) && e.key === 'o') { e.preventDefault(); openFile() }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [saveFile, openFile])

  const wordCount = content.trim() ? content.trim().split(/\s+/).length : 0

  return (
    <div className="app">
      <Toolbar onOpen={openFile} onSave={saveFile} onSaveAs={saveAs} />
      <Editor
        ref={editorRef}
        value={content}
        onChange={setContent}
        interimText={interimText}
        interimAnchor={interimAnchorRef.current}
      />
      <StatusBar
        status={status}
        modelStatus={modelStatus}
        modelName={modelName}
        isRecording={isRecording}
        onToggleRecording={toggleRecording}
        wordCount={wordCount}
        downloadProgress={downloadProgress}
        devices={devices}
        selectedDeviceId={selectedDeviceId}
        onSelectDevice={setSelectedDeviceId}
      />
    </div>
  )
}
