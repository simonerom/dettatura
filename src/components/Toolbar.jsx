export default function Toolbar({ onOpen, onSave, onSaveAs }) {
  return (
    <div className="toolbar">
      <span className="toolbar-title">Dettatura</span>
      <div className="toolbar-actions">
        <button className="btn" onClick={onOpen} title="Open file (Ctrl/Cmd+O)">Open</button>
        <button className="btn" onClick={onSave} title="Save (Ctrl/Cmd+S)">Save</button>
        <button className="btn" onClick={onSaveAs} title="Save As…">Save As</button>
      </div>
    </div>
  )
}
