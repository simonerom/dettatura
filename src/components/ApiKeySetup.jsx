import { useState, useEffect, useRef } from 'react'

function truncate(key) {
  if (!key || key.length < 8) return ''
  return key.slice(0, 4) + '••••••••' + key.slice(-4)
}

export default function ApiKeySetup({ onSave, existingGladiaKey, existingGroqKey, onCancel }) {
  const [gladiaKey, setGladiaKey] = useState(existingGladiaKey ? '••••' : '')
  const [groqKey,   setGroqKey]   = useState(existingGroqKey   ? '••••' : '')
  const [error, setError]         = useState('')
  const [groqStatus, setGroqStatus] = useState(null) // null | 'testing' | 'ok' | 'error'
  const [groqError,  setGroqError]  = useState('')
  const debounceRef = useRef(null)

  const gladiaUnchanged = gladiaKey === '••••' && !!existingGladiaKey
  const groqUnchanged   = groqKey   === '••••' && !!existingGroqKey

  // Test Groq key with debounce when user types a new one
  useEffect(() => {
    if (groqUnchanged || !groqKey.trim()) {
      setGroqStatus(null)
      return
    }
    if (groqKey.trim().length < 10) return

    clearTimeout(debounceRef.current)
    setGroqStatus('testing')
    debounceRef.current = setTimeout(async () => {
      const res = await window.electronAPI.testGroqKey(groqKey.trim())
      setGroqStatus(res.ok ? 'ok' : 'error')
      setGroqError(res.ok ? '' : res.error)
    }, 800)

    return () => clearTimeout(debounceRef.current)
  }, [groqKey, groqUnchanged])

  async function handleSave() {
    const resolvedGladia = gladiaUnchanged ? existingGladiaKey : gladiaKey.trim()
    const resolvedGroq   = groqUnchanged   ? existingGroqKey   : groqKey.trim()
    if (resolvedGladia.length < 10) {
      setError('Please enter a valid Gladia API key')
      return
    }
    if (resolvedGroq && groqStatus === 'error') {
      setError('Groq API key is invalid — fix it or leave it empty')
      return
    }
    onSave({ gladiaKey: resolvedGladia, groqKey: resolvedGroq })
  }

  const groqBadge = () => {
    if (groqUnchanged)         return <span className="setup-input-badge">saved</span>
    if (groqStatus === 'testing') return <span className="setup-input-badge setup-input-badge--testing">checking…</span>
    if (groqStatus === 'ok')   return <span className="setup-input-badge setup-input-badge--ok">✓ valid</span>
    if (groqStatus === 'error') return <span className="setup-input-badge setup-input-badge--error">✗ invalid</span>
    return null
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
            onChange={e => { setGroqKey(e.target.value); setGroqStatus(null) }}
            onFocus={() => { if (groqUnchanged) setGroqKey('') }}
            onKeyDown={e => e.key === 'Enter' && handleSave()}
          />
          {groqBadge()}
        </div>
        {groqStatus === 'error' && groqError && (
          <p className="setup-error">{groqError}</p>
        )}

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
