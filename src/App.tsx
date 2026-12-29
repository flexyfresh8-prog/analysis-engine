import { useCallback, useEffect, useMemo, useState } from 'react'
import { Board, type BoardArrow } from './components/Board'
import { EvalBar } from './components/EvalBar'
import { MoveHistory } from './components/MoveHistory'
import { AnalysisPanel } from './components/AnalysisPanel'
import { EngineSettings, DEFAULT_SETTINGS, type EngineSettingsState } from './components/EngineSettings'
import { IoPanel } from './components/IoPanel'
import { useGame } from './hooks/useGame'
import { useEngine } from './hooks/useEngine'
import type { AnalyzeOptions, EngineSnapshot } from './lib/engine'
import { formatScore, uciToMove, winPercent } from './lib/notation'

export default function App() {
  const game = useGame()
  const { snapshot, generation, analyze, stop, restart } = useEngine()
  const [settings, setSettings] = useState<EngineSettingsState>(DEFAULT_SETTINGS)
  const [flipped, setFlipped] = useState(false)
  const [moveText, setMoveText] = useState('')
  const [moveError, setMoveError] = useState<string | null>(null)

  const gameOver = game.status.tone === 'over'

  const options = useMemo<AnalyzeOptions>(
    () => ({
      multipv: settings.multipv,
      ...(settings.mode === 'depth' ? { depth: settings.depth } : {}),
      ...(settings.mode === 'time' ? { movetime: settings.movetime } : {}),
      ...(settings.mode === 'infinite' ? { infinite: true } : {}),
    }),
    [settings.mode, settings.depth, settings.movetime, settings.multipv],
  )

  // Automatically analyze the exact position shown on the board.
  useEffect(() => {
    if (gameOver) {
      stop()
      return
    }
    if (!settings.auto) return
    analyze(game.fen, options)
  }, [game.fen, gameOver, settings.auto, options, generation, analyze, stop])

  // Only display analysis that belongs to the current board position.
  const boardAnalysis: EngineSnapshot =
    snapshot.fen === game.fen ? snapshot : { ...snapshot, lines: [], bestmove: null }

  const top = boardAnalysis.lines[0] ?? null
  const evalPercent = top ? winPercent(top.score) : 50
  const evalLabel = top ? formatScore(top.score) : '0.00'

  const arrows: BoardArrow[] = useMemo(() => {
    if (!settings.arrows || gameOver) return []
    return boardAnalysis.lines.slice(0, 3).map((line, i) => ({
      uci: line.pv[0],
      kind: i === 0 ? 'best' : 'alt',
    }))
  }, [boardAnalysis.lines, settings.arrows, gameOver])

  const handleBoardMove = useCallback(
    (from: string, to: string, promotion?: string) => {
      const err = game.move(from, to, promotion)
      setMoveError(err)
    },
    [game],
  )

  const handlePlayUci = useCallback(
    (uci: string) => {
      const { from, to, promotion } = uciToMove(uci)
      const err = game.move(from, to, promotion)
      setMoveError(err)
    },
    [game],
  )

  const submitMove = (e: React.FormEvent) => {
    e.preventDefault()
    const err = game.input(moveText)
    setMoveError(err)
    if (!err) setMoveText('')
  }

  const handleReset = () => {
    if (game.state.moves.length === 0 || window.confirm('Reset the board and clear the move list?')) {
      game.reset()
      setMoveError(null)
    }
  }

  // Keyboard shortcuts (ignored while typing in a field).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
      if (e.key === 'ArrowLeft') game.undo()
      else if (e.key === 'ArrowRight') game.redo()
      else if (e.key === 'f' || e.key === 'F') setFlipped((f) => !f)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [game])

  return (
    <div className="app">
      <header className="app-header">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">♞</span>
          <div>
            <h1>Analysis Engine</h1>
            <p>Manual chess analysis powered by Stockfish 17.1 WebAssembly</p>
          </div>
        </div>
        <span className={`header-status ${snapshot.status}`}>
          <span className="dot" />
          {snapshot.status === 'loading'
            ? 'Loading engine'
            : snapshot.status === 'error'
              ? 'Engine error'
              : snapshot.status === 'analyzing'
                ? 'Analyzing'
                : 'Engine ready'}
        </span>
      </header>

      <main className="layout">
        <section className="board-column">
          <div className="board-row">
            <EvalBar percent={evalPercent} label={evalLabel} flipped={flipped} />
            <Board
              fen={game.fen}
              lastMove={game.lastMove ? { from: game.lastMove.from, to: game.lastMove.to } : null}
              checkSquare={game.status.checkSquare}
              arrows={arrows}
              flipped={flipped}
              onMove={handleBoardMove}
            />
          </div>

          <div className={`game-status ${game.status.tone}`} role="status" aria-live="polite">
            {game.status.text}
          </div>

          <div className="toolbar">
            <button type="button" className="ghost" onClick={() => game.goTo(0)} disabled={!game.canUndo} title="First position">
              ⏮
            </button>
            <button type="button" className="ghost" onClick={game.undo} disabled={!game.canUndo} title="Undo (←)">
              ↩ Undo
            </button>
            <button type="button" className="ghost" onClick={game.redo} disabled={!game.canRedo} title="Redo (→)">
              Redo ↪
            </button>
            <button type="button" className="ghost" onClick={() => game.goTo(game.state.moves.length)} disabled={!game.canRedo} title="Last position">
              ⏭
            </button>
            <button type="button" className="ghost" onClick={() => setFlipped((f) => !f)} title="Flip board (F)">
              ⇅ Flip
            </button>
            <button type="button" className="danger" onClick={handleReset} title="New game">
              ✕ Reset
            </button>
          </div>

          <form className="move-form" onSubmit={submitMove}>
            <input
              type="text"
              value={moveText}
              placeholder="Enter a move for either side — SAN (Nf3) or UCI (g1f3)"
              spellCheck={false}
              autoComplete="off"
              aria-label="Move in SAN or UCI notation"
              onChange={(e) => {
                setMoveText(e.target.value)
                setMoveError(null)
              }}
            />
            <button type="submit" className="primary">
              Play
            </button>
          </form>
          <p className={`move-error ${moveError ? 'show' : ''}`} role="alert">
            {moveError ?? ''}
          </p>
          <p className="hint">
            You play <strong>both sides</strong>. Click or drag a piece, or type a move. The engine
            never moves for you — it only analyzes.
          </p>
        </section>

        <aside className="side-column">
          <AnalysisPanel
            snapshot={boardAnalysis}
            fen={game.fen}
            gameOver={gameOver}
            auto={settings.auto}
            onPlayUci={handlePlayUci}
            onStop={stop}
            onAnalyze={() => analyze(game.fen, options)}
            onRestart={restart}
          />
          <EngineSettings settings={settings} onChange={setSettings} />
          <MoveHistory
            moves={game.state.moves}
            cursor={game.state.cursor}
            startFen={game.state.startFen}
            onGoTo={game.goTo}
          />
          <IoPanel
            fen={game.fen}
            onImportFen={game.importFen}
            onImportPgn={game.importPgn}
            onExportPgn={game.exportPgn}
          />
        </aside>
      </main>

      <footer className="app-footer">
        <span>
          Runs entirely in your browser · <a href="https://github.com/nmrugg/stockfish.js" target="_blank" rel="noreferrer">Stockfish</a> (GPL-3.0) ·{' '}
          <a href="https://github.com/jhlywa/chess.js" target="_blank" rel="noreferrer">chess.js</a> (BSD-2)
        </span>
      </footer>
    </div>
  )
}
