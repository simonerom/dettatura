import { forwardRef } from 'react'

const Editor = forwardRef(function Editor({ value, onChange, interimText, cursorPos }, ref) {
  const before = interimText ? value.slice(0, cursorPos) : null
  const after  = interimText ? value.slice(cursorPos) : null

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
