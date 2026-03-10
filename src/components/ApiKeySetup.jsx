import { useState } from 'react'

export default function ApiKeySetup({ onSave }) {
  const [key, setKey] = useState('')
  const [error, setError] = useState('')

  function handleSave() {
    const trimmed = key.trim()
    if (!trimmed.startsWith('Token ') && trimmed.length < 20) {
      setError('Please enter a valid Deepgram API key')
      return
    }
    onSave(trimmed)
  }

  return (
    <div className="setup-overlay">
      <div className="setup-card">
        <h2 className="setup-title">Deepgram API Key</h2>
        <p className="setup-desc">
          Dettatura uses <strong>Deepgram</strong> for real-time transcription.<br />
          Create a free account at <span className="setup-link" onClick={() => window.electronAPI?.openExternal?.('https://console.deepgram.com')}>console.deepgram.com</span> — 200 hours/month free.
        </p>
        <input
          className="setup-input"
          type="password"
          placeholder="Paste your API key here…"
          value={key}
          onChange={e => { setKey(e.target.value); setError('') }}
          onKeyDown={e => e.key === 'Enter' && handleSave()}
          autoFocus
        />
        {error && <p className="setup-error">{error}</p>}
        <button className="setup-btn" onClick={handleSave} disabled={!key.trim()}>
          Save &amp; Continue
        </button>
      </div>
    </div>
  )
}
