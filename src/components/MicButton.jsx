export default function MicButton({ isRecording, onClick, disabled }) {
  return (
    <button
      className={`mic-btn ${isRecording ? 'mic-btn--active' : ''} ${disabled ? 'mic-btn--disabled' : ''}`}
      onClick={onClick}
      disabled={disabled}
      title={isRecording ? 'Stop recording (Space)' : 'Start recording (Space)'}
      aria-label={isRecording ? 'Stop recording' : 'Start recording'}
    >
      <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
        {/* Mic capsule */}
        <rect x="9" y="2" width="6" height="12" rx="3" fill="currentColor"/>
        {/* Mic stand arc */}
        <path
          d="M5 10a7 7 0 0 0 14 0"
          stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" fill="none"
        />
        {/* Stem */}
        <line x1="12" y1="17" x2="12" y2="21" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/>
        {/* Base */}
        <line x1="8" y1="21" x2="16" y2="21" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/>
      </svg>
      {isRecording && <span className="mic-ring" />}
    </button>
  )
}
