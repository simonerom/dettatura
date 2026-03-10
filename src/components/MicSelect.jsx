export default function MicSelect({ devices, selectedDeviceId, onSelect, disabled }) {
  if (!devices.length) return null

  const current = devices.find(d => d.deviceId === selectedDeviceId) || devices[0]

  return (
    <div className="mic-select-wrap" title="Select microphone">
      <svg className="mic-select-icon" viewBox="0 0 16 16" fill="none">
        <path d="M8 1a2.5 2.5 0 0 0-2.5 2.5v4a2.5 2.5 0 0 0 5 0v-4A2.5 2.5 0 0 0 8 1Z" fill="currentColor"/>
        <path d="M4 7.5a4 4 0 0 0 8 0M8 11.5v2.5M6 14h4" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" fill="none"/>
      </svg>
      <select
        className="mic-select"
        value={selectedDeviceId || ''}
        onChange={e => onSelect(e.target.value || null)}
        disabled={disabled}
      >
        {devices.map(d => (
          <option key={d.deviceId} value={d.deviceId}>
            {d.label || `Microphone ${d.deviceId.slice(0, 6)}`}
          </option>
        ))}
      </select>
      <svg className="mic-select-chevron" viewBox="0 0 10 6" fill="none">
        <path d="M1 1l4 4 4-4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round"/>
      </svg>
    </div>
  )
}
