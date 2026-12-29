import { describe, expect, it } from 'vitest'
import { START_FEN } from './game'
import {
  formatNodes,
  formatNps,
  formatScore,
  isUci,
  normalizeUci,
  pvToSan,
  uciToMove,
  uciToSan,
  winPercent,
} from './notation'

describe('UCI detection and parsing', () => {
  it('recognizes UCI moves', () => {
    expect(isUci('e2e4')).toBe(true)
    expect(isUci('g1f3')).toBe(true)
    expect(isUci('e7e8q')).toBe(true)
    expect(isUci('e2-e4')).toBe(true)
  })

  it('does not misclassify SAN as UCI', () => {
    expect(isUci('e4')).toBe(false)
    expect(isUci('Nf3')).toBe(false)
    expect(isUci('exd5')).toBe(false)
    expect(isUci('O-O')).toBe(false)
    expect(isUci('e8=Q')).toBe(false)
  })

  it('parses UCI into from/to/promotion', () => {
    expect(uciToMove('e2e4')).toEqual({ from: 'e2', to: 'e4' })
    expect(uciToMove('e7e8q')).toEqual({ from: 'e7', to: 'e8', promotion: 'q' })
  })

  it('normalizes dashes and case', () => {
    expect(normalizeUci('E2-E4')).toBe('e2e4')
  })
})

describe('SAN conversion', () => {
  it('converts UCI to SAN', () => {
    expect(uciToSan(START_FEN, 'g1f3')).toBe('Nf3')
    expect(uciToSan(START_FEN, 'e2e4')).toBe('e4')
  })

  it('renders a principal variation as numbered SAN', () => {
    expect(pvToSan(START_FEN, ['e2e4', 'e7e5', 'g1f3', 'b8c6'])).toBe('1. e4 e5 2. Nf3 Nc6')
  })

  it('renders a PV starting with black to move', () => {
    const fen = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1'
    expect(pvToSan(fen, ['e7e5', 'g1f3'])).toBe('1… e5 2. Nf3')
  })

  it('returns the raw UCI for an illegal move instead of throwing', () => {
    expect(uciToSan(START_FEN, 'e2e5')).toBe('e2e5')
  })
})

describe('score formatting', () => {
  it('formats centipawns with sign', () => {
    expect(formatScore({ type: 'cp', value: 150 })).toBe('+1.50')
    expect(formatScore({ type: 'cp', value: -50 })).toBe('-0.50')
    expect(formatScore({ type: 'cp', value: 0 })).toBe('0.00')
  })

  it('formats mate scores', () => {
    expect(formatScore({ type: 'mate', value: 3 })).toBe('#3')
    expect(formatScore({ type: 'mate', value: -2 })).toBe('#-2')
  })
})

describe('evaluation bar win percent', () => {
  it('is 50 for an equal position', () => {
    expect(winPercent({ type: 'cp', value: 0 })).toBe(50)
    expect(winPercent(null)).toBe(50)
  })

  it('approaches 100 for a large white advantage', () => {
    expect(winPercent({ type: 'cp', value: 1000 })).toBeGreaterThan(90)
  })

  it('is 100 / 0 for forced mate', () => {
    expect(winPercent({ type: 'mate', value: 4 })).toBe(100)
    expect(winPercent({ type: 'mate', value: -4 })).toBe(0)
  })

  it('stays within bounds for extreme scores', () => {
    expect(winPercent({ type: 'cp', value: 100000 })).toBeLessThanOrEqual(98)
    expect(winPercent({ type: 'cp', value: -100000 })).toBeGreaterThanOrEqual(2)
  })
})

describe('node and nps formatting', () => {
  it('formats node counts', () => {
    expect(formatNodes(950)).toBe('950')
    expect(formatNodes(1500)).toBe('1.5k')
    expect(formatNodes(2_500_000)).toBe('2.50M')
    expect(formatNodes(3_200_000_000)).toBe('3.20B')
  })

  it('formats nodes per second', () => {
    expect(formatNps(582606)).toBe('583k n/s')
    expect(formatNps(1_500_000)).toBe('1.50M n/s')
  })
})
