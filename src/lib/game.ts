import { Chess, type Move } from 'chess.js'
import { isUci, uciToMove } from './notation'

export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

export interface GameState {
  /** FEN the game starts from (supports imported positions). */
  startFen: string
  /** SAN moves played so far (the full line, including redoable moves). */
  moves: string[]
  /** How many moves are currently applied to the board. */
  cursor: number
}

export type MoveOutcome =
  | { ok: true; state: GameState; move: Move }
  | { ok: false; error: string }

export function newGame(startFen: string = START_FEN): GameState {
  return { startFen, moves: [], cursor: 0 }
}

export function chessAt(state: GameState, cursor: number = state.cursor): Chess {
  const chess = new Chess(state.startFen)
  for (let i = 0; i < cursor; i++) chess.move(state.moves[i])
  return chess
}

export function currentFen(state: GameState): string {
  return chessAt(state).fen()
}

export function lastMove(state: GameState): Move | null {
  if (state.cursor === 0) return null
  const chess = chessAt(state, state.cursor)
  const history = chess.history({ verbose: true })
  return history[history.length - 1] ?? null
}

export function legalTargets(state: GameState, square: string): Move[] {
  const chess = chessAt(state)
  return chess.moves({ square: square as never, verbose: true }) as Move[]
}

export function isPromotionMove(state: GameState, from: string, to: string): boolean {
  return legalTargets(state, from).some((m) => m.to === to && m.promotion)
}

export function playMove(
  state: GameState,
  from: string,
  to: string,
  promotion?: string,
): MoveOutcome {
  const chess = chessAt(state)
  try {
    const move = chess.move({ from, to, ...(promotion ? { promotion } : {}) })
    const moves = [...state.moves.slice(0, state.cursor), move.san]
    return { ok: true, state: { ...state, moves, cursor: moves.length }, move }
  } catch {
    return { ok: false, error: `Illegal move: ${from}→${to}` }
  }
}

/** Accepts SAN ("Nf3", "exd5", "O-O", "e8=Q") or UCI ("g1f3", "e7e8q"). */
export function playInput(state: GameState, rawInput: string): MoveOutcome {
  const input = rawInput.trim().replace(/^\d+\s*[.…]+\s*/, '')
  if (!input) return { ok: false, error: 'Enter a move first.' }
  const chess = chessAt(state)
  try {
    const move = isUci(input) ? chess.move(uciToMove(input)) : chess.move(input)
    const moves = [...state.moves.slice(0, state.cursor), move.san]
    return { ok: true, state: { ...state, moves, cursor: moves.length }, move }
  } catch {
    return { ok: false, error: `Illegal or unrecognized move: “${rawInput.trim()}”` }
  }
}

export function undo(state: GameState): GameState {
  return state.cursor > 0 ? { ...state, cursor: state.cursor - 1 } : state
}

export function redo(state: GameState): GameState {
  return state.cursor < state.moves.length ? { ...state, cursor: state.cursor + 1 } : state
}

export function goTo(state: GameState, cursor: number): GameState {
  const clamped = Math.max(0, Math.min(state.moves.length, cursor))
  return { ...state, cursor: clamped }
}

export function loadFen(fen: string): { ok: true; state: GameState } | { ok: false; error: string } {
  const trimmed = fen.trim()
  try {
    const chess = new Chess(trimmed)
    return { ok: true, state: newGame(chess.fen()) }
  } catch (err) {
    return { ok: false, error: `Invalid FEN: ${err instanceof Error ? err.message : String(err)}` }
  }
}

export function loadPgn(pgn: string): { ok: true; state: GameState } | { ok: false; error: string } {
  const trimmed = pgn.trim()
  if (!trimmed) return { ok: false, error: 'Paste a PGN first.' }
  try {
    const chess = new Chess()
    chess.loadPgn(trimmed)
    const verbose = chess.history({ verbose: true }) as Move[]
    const headers = chess.getHeaders()
    const startFen = verbose.length > 0 ? verbose[0].before : headers.FEN || START_FEN
    // Normalize through a fresh board so the FEN is always canonical.
    const start = new Chess(startFen).fen()
    return {
      ok: true,
      state: { startFen: start, moves: verbose.map((m) => m.san), cursor: verbose.length },
    }
  } catch (err) {
    return { ok: false, error: `Invalid PGN: ${err instanceof Error ? err.message : String(err)}` }
  }
}

export function exportPgn(state: GameState): string {
  const chess = chessAt(state, state.moves.length)
  const date = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  chess.setHeader('Event', 'Analysis Engine — manual game')
  chess.setHeader('Site', 'Analysis Engine (browser)')
  chess.setHeader('Date', `${date.getFullYear()}.${pad(date.getMonth() + 1)}.${pad(date.getDate())}`)
  chess.setHeader('White', 'White')
  chess.setHeader('Black', 'Black')
  chess.setHeader('Result', '*')
  if (state.startFen !== START_FEN) {
    chess.setHeader('SetUp', '1')
    chess.setHeader('FEN', state.startFen)
  }
  return chess.pgn()
}

export interface GameStatus {
  text: string
  tone: 'normal' | 'check' | 'over'
  checkSquare: string | null
}

export function gameStatus(state: GameState): GameStatus {
  const chess = chessAt(state)
  const mover = chess.turn() === 'w' ? 'White' : 'Black'
  const other = chess.turn() === 'w' ? 'Black' : 'White'
  let checkSquare: string | null = null
  if (chess.isCheck()) {
    for (const row of chess.board()) {
      for (const cell of row) {
        if (cell && cell.type === 'k' && cell.color === chess.turn()) checkSquare = cell.square
      }
    }
  }
  if (chess.isCheckmate()) return { text: `Checkmate — ${other} wins`, tone: 'over', checkSquare }
  if (chess.isStalemate()) return { text: 'Stalemate — draw', tone: 'over', checkSquare: null }
  if (chess.isInsufficientMaterial()) return { text: 'Draw — insufficient material', tone: 'over', checkSquare: null }
  if (chess.isThreefoldRepetition()) return { text: 'Draw — threefold repetition', tone: 'over', checkSquare: null }
  if (chess.isDraw()) return { text: 'Draw — 50-move rule', tone: 'over', checkSquare: null }
  if (chess.isCheck()) return { text: `${mover} to move — check!`, tone: 'check', checkSquare }
  return { text: `${mover} to move`, tone: 'normal', checkSquare: null }
}
