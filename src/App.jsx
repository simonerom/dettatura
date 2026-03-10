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

  const {
    status, modelStatus, isRecording, toggleRecording, modelName, downloadProgress,
    devices, selectedDeviceId, setSelectedDeviceId,
  } = useWhisper({ onTranscript: insertText })

  const { openFile, saveFile, saveAs } =
    useFileOps({ content, setContent })

  function insertText(text) {
    if (!editorRef.current) return
    const ta = editorRef.current
    const start = ta.selectionStart
    const end = ta.selectionEnd
    const before = content.slice(0, start)
    const after = content.slice(end)
    const prefix = before.length > 0 && !before.endsWith(' ') && !before.endsWith('\n') ? ' ' : ''
    const newContent = before + prefix + text + after
    setContent(newContent)
    requestAnimationFrame(() => {
      const newPos = start + prefix.length + text.length
      ta.selectionStart = newPos
      ta.selectionEnd = newPos
      ta.focus()
    })
  }

  useEffect(() => {
    const handler = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 's') {
        e.preventDefault()
        saveFile()
      }
      if ((e.metaKey || e.ctrlKey) && e.key === 'o') {
        e.preventDefault()
        openFile()
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [saveFile, openFile])

  const wordCount = content.trim() ? content.trim().split(/\s+/).length : 0

  return (
    <div className="app">
      <Toolbar onOpen={openFile} onSave={saveFile} onSaveAs={saveAs} />
      <Editor ref={editorRef} value={content} onChange={setContent} />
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
