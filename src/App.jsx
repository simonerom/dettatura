import { useState, useRef, useEffect } from 'react'
import Editor from './components/Editor'
import Toolbar from './components/Toolbar'
import StatusBar from './components/StatusBar'
import useWhisper from './hooks/useWhisper'
import useFileOps from './hooks/useFileOps'
import './App.css'

export default function App() {
  const [content, setContent] = useState('')
  const editorRef = useRef(null)
  const cursorRef = useRef(0) // track insertion point across async transcriptions

  const {
    status, modelStatus, isRecording, toggleRecording, modelName, downloadProgress,
    devices, selectedDeviceId, setSelectedDeviceId,
  } = useWhisper({ onTranscript: insertText })

  const { openFile, saveFile, saveAs } =
    useFileOps({ content, setContent })

  function insertText(text) {
    setContent(prev => {
      const pos = cursorRef.current
      const before = prev.slice(0, pos)
      const after  = prev.slice(pos)
      const prefix = before.length > 0 && !before.endsWith(' ') && !before.endsWith('\n') ? ' ' : ''
      const inserted = prefix + text
      cursorRef.current = pos + inserted.length
      return before + inserted + after
    })
    // Move textarea cursor
    requestAnimationFrame(() => {
      if (!editorRef.current) return
      editorRef.current.selectionStart = cursorRef.current
      editorRef.current.selectionEnd   = cursorRef.current
    })
  }

  // Reset cursor anchor when recording stops
  useEffect(() => {
    if (!isRecording && editorRef.current) {
      cursorRef.current = editorRef.current.selectionStart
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

  // Keep cursorRef in sync when user types manually
  const handleEditorChange = (val) => {
    setContent(val)
    if (editorRef.current) cursorRef.current = editorRef.current.selectionStart
  }

  const wordCount = content.trim() ? content.trim().split(/\s+/).length : 0

  return (
    <div className="app">
      <Toolbar onOpen={openFile} onSave={saveFile} onSaveAs={saveAs} />
      <Editor ref={editorRef} value={content} onChange={handleEditorChange} />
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
