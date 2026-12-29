import type { EngineSnapshot } from '../lib/engine'
import { formatNodes, formatNps, formatScore, pvToSan, uciToSan } from '../lib/notation'

interface AnalysisPanelProps {
  snapshot: EngineSnapshot
  fen: string
  gameOver: boolean
  auto: boolean
  onPlayUci: (uci: string) => void
  onStop: () => void
  onAnalyze: () => void
  onRestart: () => void
}

export function AnalysisPanel({
  snapshot,
  fen,
  gameOver,
  auto,
  onPlayUci,
  onStop,
  onAnalyze,
  onRestart,
}: AnalysisPanelProps) {
  const { status, lines, bestmove, name } = snapshot
  const top = lines[0] ?? null
  const aggregate = lines.reduce(
    (acc, l) => ({
      nodes: Math.max(acc.nodes, l.nodes),
      nps: Math.max(acc.nps, l.nps),
      time: Math.max(acc.time, l.time),
      depth: Math.max(acc.depth, l.depth),
      seldepth: Math.max(acc.seldepth, l.seldepth),
    }),
    { nodes: 0, nps: 0, time: 0, depth: 0, seldepth: 0 },
  )

  const statusLabel =
    status === 'loading'
      ? 'Loading engine…'
      : status === 'error'
        ? 'Engine error'
        : status === 'analyzing'
          ? `Analyzing · depth ${aggregate.depth || '…'}`
          : gameOver
            ? 'Game over'
            : 'Ready'

  return (
    <section className="card analysis-card">
      <div className="card-head">
        <h2>Analysis</h2>
        <span className={`engine-pill ${status}`}>
          <span className="dot" />
          {statusLabel}
        </span>
      </div>

      {status === 'error' ? (
        <div className="engine-error">
          <p>{snapshot.error}</p>
          <button type="button" className="primary small" onClick={onRestart}>
            Restart engine
          </button>
        </div>
      ) : status === 'loading' ? (
        <div className="engine-loading">
          <span className="spinner" />
          <p>
            Loading <strong>{name}</strong> WebAssembly (~7 MB). Everything runs locally in your
            browser.
          </p>
        </div>
      ) : gameOver ? (
        <p className="muted empty-note">The game is over — no further analysis. Undo a move or start a new game.</p>
      ) : (
        <>
          <div className="best-row">
            <div className={`big-eval ${top ? (top.score.value >= 0 ? 'white' : 'black') : ''}`}>
              {top ? formatScore(top.score) : '—'}
            </div>
            <div className="best-move">
              <span className="label">Best move</span>
              <strong>{bestmove ? uciToSan(fen, bestmove) : top ? uciToSan(fen, top.pv[0]) : '…'}</strong>
            </div>
            <div className="analysis-actions">
              {status === 'analyzing' ? (
                <button type="button" className="danger small" onClick={onStop}>
                  Stop
                </button>
              ) : (
                !auto && (
                  <button type="button" className="primary small" onClick={onAnalyze}>
                    Analyze
                  </button>
                )
              )}
              {(bestmove || top) && (
                <button
                  type="button"
                  className="ghost small"
                  onClick={() => onPlayUci(bestmove ?? top!.pv[0])}
                  title="Play the engine's best move on the board"
                >
                  Play best
                </button>
              )}
            </div>
          </div>

          <div className="engine-stats">
            <span>depth <b>{aggregate.depth || '–'}</b>{aggregate.seldepth ? `/${aggregate.seldepth}` : ''}</span>
            <span>nodes <b>{aggregate.nodes ? formatNodes(aggregate.nodes) : '–'}</b></span>
            <span><b>{aggregate.nps ? formatNps(aggregate.nps) : '–'}</b></span>
            <span>time <b>{aggregate.time ? `${(aggregate.time / 1000).toFixed(1)}s` : '–'}</b></span>
          </div>

          <ol className="pv-list">
            {lines.map((line) => (
              <li key={line.multipv}>
                <span className={`pv-eval ${line.score.value >= 0 ? 'white' : 'black'}`}>
                  {formatScore(line.score)}
                </span>
                <span className="pv-depth">d{line.depth}</span>
                <span className="pv-moves">{pvToSan(fen, line.pv)}</span>
                <button
                  type="button"
                  className="pv-play"
                  title="Play this line's first move"
                  aria-label={`Play ${uciToSan(fen, line.pv[0])}`}
                  onClick={() => onPlayUci(line.pv[0])}
                >
                  ▸
                </button>
              </li>
            ))}
            {lines.length === 0 && status === 'analyzing' && (
              <li className="muted">Calculating…</li>
            )}
            {lines.length === 0 && status === 'ready' && (
              <li className="muted">Press Analyze or make a move to start analysis.</li>
            )}
          </ol>
          <p className="engine-name muted">{name} · WebAssembly · Web Worker</p>
        </>
      )}
    </section>
  )
}
