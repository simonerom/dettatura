import MicButton from './MicButton'
import Waveform from './Waveform'
import MicSelect from './MicSelect'

const LANGUAGES = [
  { value: 'multi',  label: 'Auto' },
  { value: 'it',     label: 'Italian' },
  { value: 'en-US',  label: 'English' },
  { value: 'es',     label: 'Spanish' },
  { value: 'fr',     label: 'French' },
  { value: 'de',     label: 'German' },
  { value: 'pt',     label: 'Portuguese' },
  { value: 'nl',     label: 'Dutch' },
  { value: 'ja',     label: 'Japanese' },
  { value: 'zh',     label: 'Chinese' },
]

export default function StatusBar({
  status, modelStatus, isRecording, onToggleRecording, wordCount,
  devices, selectedDeviceId, onSelectDevice,
  language, onChangeLanguage,
  aiCorrect, hasGroqKey, onToggleAiCorrect,
}) {
  return (
    <div className="statusbar">
      <MicButton isRecording={isRecording} onClick={onToggleRecording} disabled={modelStatus !== 'ready'} />
      <MicSelect devices={devices} selectedDeviceId={selectedDeviceId} onSelect={onSelectDevice} disabled={isRecording} />
      <Waveform active={isRecording} />
      <span className="status-text">{status}</span>
      <div className="statusbar-right">
        {hasGroqKey && (
          <button
            className={`ai-toggle ${aiCorrect ? 'ai-toggle--on' : ''}`}
            onClick={onToggleAiCorrect}
            title={aiCorrect ? 'AI correction ON — click to disable' : 'AI correction OFF — click to enable'}
          >
            ✦ AI
          </button>
        )}
        <select
          className="lang-select"
          value={language}
          onChange={e => onChangeLanguage(e.target.value)}
          disabled={isRecording}
          title="Transcription language"
        >
          {LANGUAGES.map(l => (
            <option key={l.value} value={l.value}>{l.label}</option>
          ))}
        </select>
        <span className="model-tag">Gladia</span>
        <span className="word-count">{wordCount} {wordCount === 1 ? 'word' : 'words'}</span>
      </div>
    </div>
  )
}
