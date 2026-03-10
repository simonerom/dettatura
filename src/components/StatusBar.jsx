import MicButton from './MicButton'
import Waveform from './Waveform'

export default function StatusBar({
  status, modelStatus, modelName, isRecording, onToggleRecording, wordCount, downloadProgress
}) {
  return (
    <div className="statusbar">
      {downloadProgress && downloadProgress.percent < 100 && (
        <div className="download-bar-wrap">
          <div
            className="download-bar"
            style={{ width: `${downloadProgress.percent}%` }}
          />
        </div>
      )}
      <MicButton
        isRecording={isRecording}
        onClick={onToggleRecording}
        disabled={modelStatus !== 'ready'}
      />
      <Waveform active={isRecording} />
      <span className="status-text">{status}</span>
      <div className="statusbar-right">
        <span className="model-tag">{modelName} · local</span>
        <span className="word-count">{wordCount} {wordCount === 1 ? 'word' : 'words'}</span>
      </div>
    </div>
  )
}
