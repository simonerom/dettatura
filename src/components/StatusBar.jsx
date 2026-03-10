import { useEffect, useRef } from 'react'
import MicButton from './MicButton'
import Waveform from './Waveform'

export default function StatusBar({
  status, modelStatus, modelName, isRecording, onToggleRecording, wordCount
}) {
  return (
    <div className="statusbar">
      <MicButton isRecording={isRecording} onClick={onToggleRecording} disabled={modelStatus !== 'ready'} />
      <Waveform active={isRecording} />
      <span className="status-text">{status}</span>
      <div className="statusbar-right">
        <span className="model-tag">{modelName} · local</span>
        <span className="word-count">{wordCount} {wordCount === 1 ? 'word' : 'words'}</span>
      </div>
    </div>
  )
}
