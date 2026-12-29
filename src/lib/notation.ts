import { Chess } from 'chess.js'
import type { EngineScore } from './engine'

export const UCI_MOVE_RE = /^[a-h][1-8][a-h][1-8][qrbn]?$/

export function isUci(input: string): boolean {
  return UCI_MOVE_RE.test(input.toLowerCase().replace(/[-\s]/g, ''))
}

export function normalizeUci(input: string): string {
  return input.toLowerCase().replace(/[-\s]/g, '')
}

export function uciToMove(uci: string): { from: string; to: string; promotion?: string } {
  const clean = normalizeUci(uci)
  return {
    from: clean.slice(0, 2),
    to: clean.slice(2, 4),
    ...(clean.length > 4 ? { promotion: clean[4] } : {}),
  }
}

export function uciToSan(fen: string, uci: string): string {
  try {
    const chess = new Chess(fen)
    const move = chess.move(uciToMove(uci))
    return move.san
  } catch {
    return uci
  }
}

/** Render a UCI principal variation as numbered SAN text. */
export function pvToSan(fen: string, pv: string[], maxPlies = 14): string {
  const chess = new Chess(fen)
  const parts: string[] = []
  const limit = Math.min(pv.length, maxPlies)
  for (let i = 0; i < limit; i++) {
    const number = Number(chess.fen().split(' ')[5])
    const white = chess.turn() === 'w'
    let san: string
    try {
      san = chess.move(uciToMove(pv[i])).san
    } catch {
      break
    }
    if (white) parts.push(`${number}. ${san}`)
    else if (i === 0) parts.push(`${number}… ${san}`)
    else parts.push(san)
  }
  return parts.join(' ')
}

export function formatScore(score: EngineScore): string {
  if (score.type === 'mate') {
    return score.value === 0 ? '#0' : `#${score.value > 0 ? '' : '-'}${Math.abs(score.value)}`
  }
  const pawns = score.value / 100
  return `${pawns > 0 ? '+' : ''}${pawns.toFixed(2)}`
}

/** Win probability for the evaluation bar (0–100, White's share). */
export function winPercent(score: EngineScore | null): number {
  if (!score) return 50
  if (score.type === 'mate') {
    if (score.value === 0) return 50
    return score.value > 0 ? 100 : 0
  }
  const pct = 50 + 50 * (2 / (1 + Math.exp(-0.004 * score.value)) - 1)
  return Math.max(2, Math.min(98, pct))
}

export function formatNodes(nodes: number): string {
  if (nodes >= 1_000_000_000) return `${(nodes / 1_000_000_000).toFixed(2)}B`
  if (nodes >= 1_000_000) return `${(nodes / 1_000_000).toFixed(2)}M`
  if (nodes >= 1_000) return `${(nodes / 1_000).toFixed(1)}k`
  return String(nodes)
}

export function formatNps(nps: number): string {
  if (nps >= 1_000_000) return `${(nps / 1_000_000).toFixed(2)}M n/s`
  if (nps >= 1_000) return `${Math.round(nps / 1_000)}k n/s`
  return `${nps} n/s`
}
