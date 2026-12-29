import { useEffect, useRef, useState } from 'react'

interface IoPanelProps {
  fen: string
  onImportFen: (fen: string) => string | null
  onImportPgn: (pgn: string) => string | null
  onExportPgn: () => string
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    try {
      const area = document.createElement('textarea')
      area.value = text
      area.style.position = 'fixed'
      area.style.opacity = '0'
      document.body.appendChild(area)
      area.select()
      const ok = document.execCommand('copy')
      document.body.removeChild(area)
      return ok
    } catch {
      return false
    }
  }
}

export function IoPanel({ fen, onImportFen, onImportPgn, onExportPgn }: IoPanelProps) {
  const [tab, setTab] = useState<'fen' | 'pgn'>('fen')
  const [fenDraft, setFenDraft] = useState(fen)
  const [pgnDraft, setPgnDraft] = useState('')
  const [message, setMessage] = useState<{ text: string; kind: 'ok' | 'err' } | null>(null)
  const fenFocused = useRef(false)
  const messageTimer = useRef<ReturnType<typeof setTimeout>>()

  useEffect(() => {
    if (!fenFocused.current) setFenDraft(fen)
  }, [fen])

  useEffect(() => () => clearTimeout(messageTimer.current), [])

  const flash = (text: string, kind: 'ok' | 'err') => {
    setMessage({ text, kind })
    clearTimeout(messageTimer.current)
    messageTimer.current = setTimeout(() => setMessage(null), 3500)
  }

  const handleCopy = async (text: string, what: string) => {
    const ok = await copyText(text)
    flash(ok ? `${what} copied to clipboard.` : `Could not copy — select the text manually.`, ok ? 'ok' : 'err')
  }

  const downloadPgn = () => {
    const pgn = onExportPgn()
    setPgnDraft(pgn)
    const blob = new Blob([pgn], { type: 'application/x-chess-pgn' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'analysis-engine.pgn'
    a.click()
    URL.revokeObjectURL(url)
    flash('PGN downloaded.', 'ok')
  }

  return (
    <section className="card io-card">
      <div className="card-head">
        <h2>Import / Export</h2>
        <div className="tabs" role="tablist">
          <button type="button" role="tab" aria-selected={tab === 'fen'} className={tab === 'fen' ? 'active' : ''} onClick={() => setTab('fen')}>
            FEN
          </button>
          <button type="button" role="tab" aria-selected={tab === 'pgn'} className={tab === 'pgn' ? 'active' : ''} onClick={() => setTab('pgn')}>
            PGN
          </button>
        </div>
      </div>

      {tab === 'fen' ? (
        <div className="io-body">
          <label className="field">
            <span>Position (FEN)</span>
            <input
              type="text"
              className="mono"
              value={fenDraft}
              spellCheck={false}
              onFocus={() => (fenFocused.current = true)}
              onBlur={() => {
                fenFocused.current = false
              }}
              onChange={(e) => setFenDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  const err = onImportFen(fenDraft)
                  flash(err ?? 'Position loaded.', err ? 'err' : 'ok')
                }
              }}
            />
          </label>
          <div className="io-actions">
            <button
              type="button"
              className="primary small"
              onClick={() => {
                const err = onImportFen(fenDraft)
                flash(err ?? 'Position loaded.', err ? 'err' : 'ok')
              }}
            >
              Load FEN
            </button>
            <button type="button" className="ghost small" onClick={() => handleCopy(fen, 'FEN')}>
              Copy current FEN
            </button>
          </div>
        </div>
      ) : (
        <div className="io-body">
          <label className="field">
            <span>Game (PGN)</span>
            <textarea
              className="mono"
              rows={6}
              value={pgnDraft}
              spellCheck={false}
              placeholder={'Paste a PGN here, then press Import PGN.\nExample: 1. e4 e5 2. Nf3 Nc6 3. Bb5 a6'}
              onChange={(e) => setPgnDraft(e.target.value)}
            />
          </label>
          <div className="io-actions">
            <button
              type="button"
              className="primary small"
              onClick={() => {
                const err = onImportPgn(pgnDraft)
                flash(err ?? 'Game imported.', err ? 'err' : 'ok')
              }}
            >
              Import PGN
            </button>
            <button
              type="button"
              className="ghost small"
              onClick={() => {
                setPgnDraft(onExportPgn())
                flash('Current game exported below.', 'ok')
              }}
            >
              Export game
            </button>
            <button type="button" className="ghost small" onClick={() => handleCopy(pgnDraft || onExportPgn(), 'PGN')}>
              Copy
            </button>
            <button type="button" className="ghost small" onClick={downloadPgn}>
              Download
            </button>
          </div>
        </div>
      )}

      <p className={`io-message ${message?.kind ?? ''}`} role="status" aria-live="polite">
        {message?.text ?? ''}
      </p>
    </section>
  )
}
