import { forwardRef } from 'react'

// The editor uses a textarea (for editing) overlaid with a div (for interim highlight).
// The div mirrors the textarea content exactly, with the interim text shown in a muted color.
const Editor = forwardRef(function Editor({ value, onChange, interimText, interimAnchor }, ref) {
  // Build display segments: text before interim, interim (grey), text after
  const before = interimText && interimAnchor != null ? value.slice(0, interimAnchor) : null
  const after  = interimText && interimAnchor != null ? value.slice(interimAnchor) : null

  return (
    <div className="editor-wrap">
      <textarea
        ref={ref}
        className="editor"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={!interimText ? 'Start typing or press the microphone to dictate…' : ''}
        spellCheck
        autoFocus
      />
      {interimText && (
        <div className="editor editor-overlay" aria-hidden>
          {before}<span className="interim">{interimText}</span>{after}
        </div>
      )}
    </div>
  )
})

export default Editor
