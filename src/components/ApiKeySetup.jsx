import { useState } from 'react'

export default function ApiKeySetup({ onSave, existingGroqKey }) {
  const [gladiaKey, setGladiaKey] = useState('')
  const [groqKey, setGroqKey]     = useState(existingGroqKey || '')
  const [error, setError]         = useState('')

  function handleSave() {
    if (gladiaKey.trim().length < 10) {
      setError('Please enter a valid Gladia API key')
      return
    }
    onSave({ gladiaKey: gladiaKey.trim(), groqKey: groqKey.trim() })
  }

  return (
    <div className="setup-overlay">
      <div className="setup-card">
        <h2 className="setup-title">API Keys</h2>

        <p className="setup-desc">
          <strong>Gladia</strong> — real-time speech transcription.<br />
          Get a free key at <span className="setup-link"
            onClick={() => window.electronAPI?.openExternal?.('https://app.gladia.io')}>
            app.gladia.io
          </span>
        </p>
        <input
          className="setup-input"
          type="password"
          placeholder="Gladia API key (required)…"
          value={gladiaKey}
          onChange={e => { setGladiaKey(e.target.value); setError('') }}
          onKeyDown={e => e.key === 'Enter' && handleSave()}
          autoFocus
        />

        <p className="setup-desc" style={{ marginTop: '20px' }}>
          <strong>Groq</strong> — optional AI correction of transcription errors.<br />
          Get a free key at <span className="setup-link"
            onClick={() => window.electronAPI?.openExternal?.('https://console.groq.com')}>
            console.groq.com
          </span>
        </p>
        <input
          className="setup-input"
          type="password"
          placeholder="Groq API key (optional)…"
          value={groqKey}
          onChange={e => setGroqKey(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && handleSave()}
        />

        {error && <p className="setup-error">{error}</p>}
        <button className="setup-btn" onClick={handleSave} disabled={!gladiaKey.trim()}
          style={{ marginTop: '24px' }}>
          Save &amp; Continue
        </button>
      </div>
    </div>
  )
}
