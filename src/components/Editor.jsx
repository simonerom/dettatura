import { forwardRef } from 'react'

const Editor = forwardRef(function Editor({ value, onChange }, ref) {
  return (
    <div className="editor-wrap">
      <textarea
        ref={ref}
        className="editor"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Start typing or press the microphone to dictate…"
        spellCheck
        autoFocus
      />
    </div>
  )
})

export default Editor
