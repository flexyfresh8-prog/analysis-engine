import { useCallback, useMemo, useState } from 'react'
import {
  type GameState,
  type MoveOutcome,
  chessAt,
  currentFen,
  exportPgn,
  gameStatus,
  goTo,
  lastMove,
  loadFen,
  loadPgn,
  newGame,
  playInput,
  playMove,
  redo,
  undo,
} from '../lib/game'

export function useGame() {
  const [state, setState] = useState<GameState>(() => newGame())

  const chess = useMemo(() => chessAt(state), [state])
  const fen = useMemo(() => currentFen(state), [state])
  const status = useMemo(() => gameStatus(state), [state])
  const last = useMemo(() => lastMove(state), [state])

  const apply = useCallback((outcome: MoveOutcome): string | null => {
    if (outcome.ok) {
      setState(outcome.state)
      return null
    }
    return outcome.error
  }, [])

  const move = useCallback(
    (from: string, to: string, promotion?: string) =>
      apply(playMove(state, from, to, promotion)),
    [state, apply],
  )

  const input = useCallback((text: string) => apply(playInput(state, text)), [state, apply])

  const importFen = useCallback((text: string) => {
    const result = loadFen(text)
    if (result.ok) {
      setState(result.state)
      return null
    }
    return result.error
  }, [])

  const importPgn = useCallback((text: string) => {
    const result = loadPgn(text)
    if (result.ok) {
      setState(result.state)
      return null
    }
    return result.error
  }, [])

  return {
    state,
    chess,
    fen,
    status,
    lastMove: last,
    move,
    input,
    importFen,
    importPgn,
    exportPgn: () => exportPgn(state),
    undo: () => setState((s) => undo(s)),
    redo: () => setState((s) => redo(s)),
    goTo: (index: number) => setState((s) => goTo(s, index)),
    reset: () => setState(newGame()),
    canUndo: state.cursor > 0,
    canRedo: state.cursor < state.moves.length,
  }
}

export type GameApi = ReturnType<typeof useGame>
