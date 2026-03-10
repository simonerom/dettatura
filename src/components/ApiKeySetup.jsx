import { useState } from 'react'

function truncate(key) {
  if (!key || key.length < 8) return ''
  return key.slice(0, 4) + '••••••••' + key.slice(-4)
}

export default function ApiKeySetup({ onSave, existingGladiaKey, existingGroqKey, onCancel }) {
  // If key already exists, start with a sentinel so we know "unchanged"
  const [gladiaKey, setGladiaKey] = useState(existingGladiaKey ? '••••' : '')
  const [groqKey,   setGroqKey]   = useState(existingGroqKey   ? '••••' : '')
  const [error, setError]         = useState('')

  // True if the field still holds the unchanged sentinel value
  const gladiaUnchanged = gladiaKey === '••••' && !!existingGladiaKey
  const groqUnchanged   = groqKey   === '••••' && !!existingGroqKey

  function handleSave() {
    const resolvedGladia = gladiaUnchanged ? existingGladiaKey : gladiaKey.trim()
    const resolvedGroq   = groqUnchanged   ? existingGroqKey   : groqKey.trim()
    if (resolvedGladia.length < 10) {
      setError('Please enter a valid Gladia API key')
      return
    }
    onSave({ gladiaKey: resolvedGladia, groqKey: resolvedGroq })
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
        <div className="setup-input-wrap">
          <input
            className="setup-input"
            type={gladiaUnchanged ? 'text' : 'password'}
            placeholder="Gladia API key (required)…"
            value={gladiaUnchanged ? truncate(existingGladiaKey) : gladiaKey}
            onChange={e => { setGladiaKey(e.target.value); setError('') }}
            onFocus={() => { if (gladiaUnchanged) setGladiaKey('') }}
            onKeyDown={e => e.key === 'Enter' && handleSave()}
            autoFocus
          />
          {existingGladiaKey && gladiaUnchanged && (
            <span className="setup-input-badge">saved</span>
          )}
        </div>

        <p className="setup-desc" style={{ marginTop: '20px' }}>
          <strong>Groq</strong> — optional AI correction of transcription errors.<br />
          Get a free key at <span className="setup-link"
            onClick={() => window.electronAPI?.openExternal?.('https://console.groq.com')}>
            console.groq.com
          </span>
        </p>
        <div className="setup-input-wrap">
          <input
            className="setup-input"
            type={groqUnchanged ? 'text' : 'password'}
            placeholder="Groq API key (optional)…"
            value={groqUnchanged ? truncate(existingGroqKey) : groqKey}
            onChange={e => setGroqKey(e.target.value)}
            onFocus={() => { if (groqUnchanged) setGroqKey('') }}
            onKeyDown={e => e.key === 'Enter' && handleSave()}
          />
          {existingGroqKey && groqUnchanged && (
            <span className="setup-input-badge">saved</span>
          )}
        </div>

        {error && <p className="setup-error">{error}</p>}
        <div style={{ display: 'flex', gap: '10px', marginTop: '24px' }}>
          <button
            className="setup-btn"
            onClick={handleSave}
            disabled={!gladiaUnchanged && gladiaKey.trim().length < 10}
          >
            Save &amp; Continue
          </button>
          {onCancel && (
            <button className="setup-btn setup-btn--cancel" onClick={onCancel}>
              Cancel
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
