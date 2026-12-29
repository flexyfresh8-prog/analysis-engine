import { describe, expect, it } from 'vitest'
import {
  START_FEN,
  chessAt,
  currentFen,
  exportPgn,
  gameStatus,
  goTo,
  isPromotionMove,
  lastMove,
  legalTargets,
  loadFen,
  loadPgn,
  newGame,
  playInput,
  playMove,
  redo,
  undo,
} from './game'

describe('legal and illegal moves', () => {
  it('accepts a legal opening pawn move', () => {
    const result = playMove(newGame(), 'e2', 'e4')
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.move.san).toBe('e4')
      expect(result.state.cursor).toBe(1)
    }
  })

  it('rejects an illegal pawn move (three squares)', () => {
    const result = playMove(newGame(), 'e2', 'e5')
    expect(result.ok).toBe(false)
  })

  it('rejects moving a piece that cannot legally move', () => {
    const result = playMove(newGame(), 'g1', 'g3')
    expect(result.ok).toBe(false)
  })

  it('lists legal targets for a knight', () => {
    const targets = legalTargets(newGame(), 'g1').map((m) => m.to).sort()
    expect(targets).toEqual(['f3', 'h3'])
  })
})

describe('manual moves for both colors', () => {
  it('alternates turns and records both sides', () => {
    let state = newGame()
    const sequence: Array<[string, string]> = [
      ['e2', 'e4'],
      ['e7', 'e5'],
      ['g1', 'f3'],
      ['b8', 'c6'],
    ]
    for (const [from, to] of sequence) {
      const result = playMove(state, from, to)
      expect(result.ok).toBe(true)
      if (result.ok) state = result.state
    }
    expect(state.moves).toEqual(['e4', 'e5', 'Nf3', 'Nc6'])
    expect(chessAt(state).turn()).toBe('w')
    expect(state.cursor).toBe(4)
  })

  it('accepts SAN input for both sides', () => {
    let state = newGame()
    for (const san of ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5']) {
      const result = playInput(state, san)
      expect(result.ok).toBe(true)
      if (result.ok) state = result.state
    }
    expect(state.moves).toEqual(['e4', 'e5', 'Nf3', 'Nc6', 'Bb5'])
  })

  it('accepts UCI input for both sides', () => {
    let state = newGame()
    for (const uci of ['e2e4', 'e7e5', 'g1f3', 'b8c6']) {
      const result = playInput(state, uci)
      expect(result.ok).toBe(true)
      if (result.ok) state = result.state
    }
    expect(state.moves).toEqual(['e4', 'e5', 'Nf3', 'Nc6'])
  })

  it('rejects an illegal SAN move', () => {
    expect(playInput(newGame(), 'Ke2').ok).toBe(false)
  })

  it('strips move numbers from input', () => {
    const result = playInput(newGame(), '1. e4')
    expect(result.ok).toBe(true)
    if (result.ok) expect(result.move.san).toBe('e4')
  })
})

describe('FEN import and export', () => {
  const middlegame = 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 4'

  it('imports a valid FEN and normalizes it', () => {
    const result = loadFen(middlegame)
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(currentFen(result.state)).toBe(middlegame)
      expect(chessAt(result.state).turn()).toBe('b')
    }
  })

  it('rejects an invalid FEN', () => {
    expect(loadFen('this is not a fen').ok).toBe(false)
    expect(loadFen('8/8/8/8/8/8/8/8 w - - 0 1').ok).toBe(false) // no kings
  })

  it('exports the current position as FEN', () => {
    let state = newGame()
    const r = playMove(state, 'e2', 'e4')
    if (r.ok) state = r.state
    expect(currentFen(state)).toBe(
      'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1',
    )
  })

  it('plays correctly from an imported FEN (black to move)', () => {
    const loaded = loadFen(middlegame)
    expect(loaded.ok).toBe(true)
    if (loaded.ok) {
      const result = playInput(loaded.state, 'a6')
      expect(result.ok).toBe(true)
    }
  })
})

describe('PGN import and export', () => {
  const pgn = '1. e4 e5 2. Nf3 Nc6 3. Bb5 a6'

  it('imports a PGN game', () => {
    const result = loadPgn(pgn)
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.state.moves).toEqual(['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6'])
      expect(result.state.cursor).toBe(6)
      expect(result.state.startFen).toBe(START_FEN)
    }
  })

  it('rejects an invalid PGN', () => {
    expect(loadPgn('1. e4 e5 2. Ke9').ok).toBe(false)
    expect(loadPgn('').ok).toBe(false)
  })

  it('exports a game as PGN with headers and moves', () => {
    const loaded = loadPgn(pgn)
    expect(loaded.ok).toBe(true)
    if (loaded.ok) {
      const out = exportPgn(loaded.state)
      expect(out).toContain('[Event ')
      expect(out).toContain('1. e4 e5')
      expect(out).toContain('Nf3')
      expect(out).toContain('Bb5')
    }
  })

  it('round-trips a PGN with a custom starting FEN', () => {
    const fen = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1'
    const pgnWithFen = `[SetUp "1"]\n[FEN "${fen}"]\n\n1... e5 2. Nf3`
    const loaded = loadPgn(pgnWithFen)
    expect(loaded.ok).toBe(true)
    if (loaded.ok) {
      expect(loaded.state.startFen).toBe(fen)
      expect(loaded.state.moves).toEqual(['e5', 'Nf3'])
      const out = exportPgn(loaded.state)
      expect(out).toContain('[FEN "')
      expect(out).toContain('[SetUp "1"]')
    }
  })
})

describe('undo and redo', () => {
  it('undoes and redoes moves', () => {
    let state = newGame()
    for (const uci of ['e2e4', 'e7e5', 'g1f3']) {
      const r = playInput(state, uci)
      if (r.ok) state = r.state
    }
    expect(state.cursor).toBe(3)
    state = undo(state)
    expect(state.cursor).toBe(2)
    expect(currentFen(state)).toContain(' w ') // white to move after 1.e4 e5
    state = redo(state)
    expect(state.cursor).toBe(3)
    expect(state.moves[2]).toBe('Nf3')
  })

  it('does not undo past the start or redo past the end', () => {
    let state = newGame()
    state = undo(state)
    expect(state.cursor).toBe(0)
    const r = playInput(state, 'e4')
    if (r.ok) state = r.state
    state = redo(state)
    expect(state.cursor).toBe(1)
  })

  it('truncates the redo branch when a new move is played after undo', () => {
    let state = newGame()
    for (const uci of ['e2e4', 'e7e5', 'g1f3']) {
      const r = playInput(state, uci)
      if (r.ok) state = r.state
    }
    state = undo(state) // back to after 1.e4 e5
    const r = playInput(state, 'd4') // diverge
    expect(r.ok).toBe(true)
    if (r.ok) state = r.state
    expect(state.moves).toEqual(['e4', 'e5', 'd4'])
    expect(state.cursor).toBe(3)
  })

  it('goTo navigates to an arbitrary ply', () => {
    let state = newGame()
    for (const uci of ['e2e4', 'e7e5', 'g1f3', 'b8c6']) {
      const r = playInput(state, uci)
      if (r.ok) state = r.state
    }
    expect(currentFen(goTo(state, 0))).toBe(START_FEN)
    expect(goTo(state, 2).cursor).toBe(2)
    expect(goTo(state, 99).cursor).toBe(4) // clamped
  })

  it('reports the last move', () => {
    let state = newGame()
    const r = playInput(state, 'e4')
    if (r.ok) state = r.state
    const lm = lastMove(state)
    expect(lm?.from).toBe('e2')
    expect(lm?.to).toBe('e4')
    expect(lastMove(newGame())).toBeNull()
  })
})

describe('promotion', () => {
  const promoFen = '8/P7/8/8/8/8/8/4K2k w - - 0 1'

  it('detects a promotion move', () => {
    const loaded = loadFen(promoFen)
    expect(loaded.ok).toBe(true)
    if (loaded.ok) {
      expect(isPromotionMove(loaded.state, 'a7', 'a8')).toBe(true)
    }
  })

  it('promotes to a queen via UCI', () => {
    const loaded = loadFen(promoFen)
    if (loaded.ok) {
      const r = playInput(loaded.state, 'a7a8q')
      expect(r.ok).toBe(true)
      if (r.ok) expect(r.move.san).toContain('=Q')
    }
  })

  it('promotes to a knight via SAN', () => {
    const loaded = loadFen(promoFen)
    if (loaded.ok) {
      const r = playInput(loaded.state, 'a8=N')
      expect(r.ok).toBe(true)
      if (r.ok) expect(r.move.san).toContain('=N')
    }
  })
})

describe('game status', () => {
  it("detects fool's mate checkmate", () => {
    let state = newGame()
    for (const uci of ['f2f3', 'e7e5', 'g2g4', 'd8h4']) {
      const r = playInput(state, uci)
      expect(r.ok).toBe(true)
      if (r.ok) state = r.state
    }
    const status = gameStatus(state)
    expect(status.tone).toBe('over')
    expect(status.text).toContain('Checkmate')
    expect(status.text).toContain('Black')
  })

  it('reports check with the checked king square', () => {
    const loaded = loadFen('4k3/8/8/8/8/8/4q3/4K3 w - - 0 1')
    if (loaded.ok) {
      const status = gameStatus(loaded.state)
      expect(status.tone).toBe('check')
      expect(status.checkSquare).toBe('e1')
    }
  })

  it('reports stalemate', () => {
    const loaded = loadFen('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1')
    if (loaded.ok) {
      expect(gameStatus(loaded.state).text).toContain('Stalemate')
    }
  })

  it('reports the side to move in a normal position', () => {
    expect(gameStatus(newGame()).text).toBe('White to move')
  })
})
