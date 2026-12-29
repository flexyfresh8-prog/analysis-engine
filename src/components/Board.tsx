import { useMemo, useRef, useState } from 'react'
import { Chess, type Square } from 'chess.js'

const FILES = 'abcdefgh'
const SIZE = 800
const CELL = SIZE / 8
const PIECE_BASE = `${import.meta.env.BASE_URL}pieces/`

export interface BoardArrow {
  uci: string
  kind: 'best' | 'alt'
}

interface BoardProps {
  fen: string
  lastMove: { from: string; to: string } | null
  checkSquare: string | null
  arrows: BoardArrow[]
  flipped: boolean
  onMove: (from: string, to: string, promotion?: string) => void
}

interface DragState {
  from: Square
  x: number
  y: number
  moved: boolean
}

const PIECE_NAMES: Record<string, string> = {
  k: 'king', q: 'queen', r: 'rook', b: 'bishop', n: 'knight', p: 'pawn',
}

export function Board({ fen, lastMove, checkSquare, arrows, flipped, onMove }: BoardProps) {
  const chess = useMemo(() => new Chess(fen), [fen])
  const svgRef = useRef<SVGSVGElement>(null)
  const [selected, setSelected] = useState<Square | null>(null)
  const [drag, setDrag] = useState<DragState | null>(null)
  const [promo, setPromo] = useState<{ from: Square; to: Square } | null>(null)

  const targets = useMemo(() => {
    if (!selected) return new Map<string, boolean>()
    const map = new Map<string, boolean>()
    for (const m of chess.moves({ square: selected, verbose: true })) {
      map.set(m.to, Boolean(m.captured) || m.flags.includes('e'))
    }
    return map
  }, [chess, selected])

  const xy = (square: string): { x: number; y: number } => {
    const file = FILES.indexOf(square[0])
    const rank = Number(square[1])
    const col = flipped ? 7 - file : file
    const row = flipped ? rank - 1 : 8 - rank
    return { x: col * CELL, y: row * CELL }
  }

  const squareAt = (clientX: number, clientY: number): Square | null => {
    const rect = svgRef.current?.getBoundingClientRect()
    if (!rect || rect.width === 0) return null
    let col = Math.floor(((clientX - rect.left) / rect.width) * 8)
    let row = Math.floor(((clientY - rect.top) / rect.height) * 8)
    if (col < 0 || col > 7 || row < 0 || row > 7) return null
    if (flipped) {
      col = 7 - col
      row = 7 - row
    }
    return `${FILES[col]}${8 - row}` as Square
  }

  const svgPoint = (clientX: number, clientY: number) => {
    const rect = svgRef.current!.getBoundingClientRect()
    return {
      x: ((clientX - rect.left) / rect.width) * SIZE,
      y: ((clientY - rect.top) / rect.height) * SIZE,
    }
  }

  const attempt = (from: Square, to: Square) => {
    const legal = chess.moves({ square: from, verbose: true }).filter((m) => m.to === to)
    if (legal.length === 0) {
      const piece = chess.get(to)
      setSelected(piece && piece.color === chess.turn() ? to : null)
      return
    }
    if (legal.some((m) => m.promotion)) {
      setPromo({ from, to })
      setSelected(null)
      return
    }
    setSelected(null)
    onMove(from, to)
  }

  const onPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (promo || e.button === 2) return
    const square = squareAt(e.clientX, e.clientY)
    if (!square) return
    if (selected && targets.has(square)) {
      attempt(selected, square)
      return
    }
    const piece = chess.get(square)
    if (piece && piece.color === chess.turn()) {
      setSelected(square)
      const p = svgPoint(e.clientX, e.clientY)
      setDrag({ from: square, x: p.x, y: p.y, moved: false })
      svgRef.current?.setPointerCapture(e.pointerId)
    } else {
      setSelected(null)
    }
  }

  const onPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!drag) return
    const p = svgPoint(e.clientX, e.clientY)
    const moved = drag.moved || Math.hypot(p.x - drag.x, p.y - drag.y) > 8
    setDrag({ ...drag, x: p.x, y: p.y, moved })
  }

  const onPointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!drag) return
    const square = squareAt(e.clientX, e.clientY)
    if (square && square !== drag.from && drag.moved) attempt(drag.from, square)
    setDrag(null)
  }

  const cancelDrag = () => setDrag(null)

  const pieces: React.ReactNode[] = []
  const board = chess.board()
  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const cell = board[r][f]
      if (!cell) continue
      if (drag?.moved && drag.from === cell.square) continue
      const { x, y } = xy(cell.square)
      pieces.push(
        <image
          key={cell.square}
          href={`${PIECE_BASE}${cell.color}${cell.type.toUpperCase()}.svg`}
          x={x}
          y={y}
          width={CELL}
          height={CELL}
          className="piece"
          aria-label={`${cell.color === 'w' ? 'white' : 'black'} ${PIECE_NAMES[cell.type]} on ${cell.square}`}
        />,
      )
    }
  }

  const squares: React.ReactNode[] = []
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const file = flipped ? 7 - col : col
      const rank = flipped ? row + 1 : 8 - row
      const square = `${FILES[file]}${rank}`
      const light = (file + rank) % 2 === 1
      const x = col * CELL
      const y = row * CELL
      const isLast = lastMove && (lastMove.from === square || lastMove.to === square)
      const isSelected = selected === square
      squares.push(
        <g key={square}>
          <rect x={x} y={y} width={CELL} height={CELL} fill={light ? '#ebecd0' : '#739552'} />
          {(isLast || isSelected) && (
            <rect x={x} y={y} width={CELL} height={CELL} fill="#f5f682" opacity={isSelected ? 0.65 : 0.45} />
          )}
          {checkSquare === square && (
            <rect x={x} y={y} width={CELL} height={CELL} fill="url(#check-glow)" />
          )}
          {targets.has(square) && !targets.get(square) && (
            <circle cx={x + CELL / 2} cy={y + CELL / 2} r={CELL * 0.16} fill="rgba(20,25,20,0.28)" />
          )}
          {targets.get(square) === true && (
            <circle
              cx={x + CELL / 2}
              cy={y + CELL / 2}
              r={CELL * 0.44}
              fill="none"
              stroke="rgba(20,25,20,0.28)"
              strokeWidth={CELL * 0.09}
            />
          )}
          {col === 0 && (
            <text x={x + 6} y={y + 24} className="coord" fill={light ? '#739552' : '#ebecd0'}>
              {rank}
            </text>
          )}
          {row === 7 && (
            <text x={x + CELL - 8} y={y + CELL - 8} className="coord" textAnchor="end" fill={light ? '#739552' : '#ebecd0'}>
              {FILES[file]}
            </text>
          )}
        </g>,
      )
    }
  }

  const arrowNodes = arrows
    .filter((a) => /^[a-h][1-8][a-h][1-8]/.test(a.uci))
    .map((a, i) => {
      const from = xy(a.uci.slice(0, 2))
      const to = xy(a.uci.slice(2, 4))
      const x1 = from.x + CELL / 2
      const y1 = from.y + CELL / 2
      const x2 = to.x + CELL / 2
      const y2 = to.y + CELL / 2
      const len = Math.hypot(x2 - x1, y2 - y1) || 1
      const shorten = CELL * 0.32
      const ex = x2 - ((x2 - x1) / len) * shorten
      const ey = y2 - ((y2 - y1) / len) * shorten
      const best = a.kind === 'best'
      return (
        <line
          key={`${a.uci}-${i}`}
          x1={x1}
          y1={y1}
          x2={ex}
          y2={ey}
          stroke={best ? '#f59e0b' : '#38bdf8'}
          strokeWidth={best ? 17 : 10}
          strokeLinecap="round"
          opacity={best ? 0.85 : 0.5}
          markerEnd={`url(#arrow-${best ? 'best' : 'alt'})`}
        />
      )
    })

  const promoColor = chess.turn()
  const promoPiece = promo ? chess.get(promo.from) : null

  return (
    <div className="board-wrap">
      <svg
        ref={svgRef}
        viewBox={`0 0 ${SIZE} ${SIZE}`}
        className="board-svg"
        role="application"
        aria-label="Chess board — click or drag pieces to move"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={cancelDrag}
        onContextMenu={(e) => e.preventDefault()}
      >
        <defs>
          <radialGradient id="check-glow">
            <stop offset="0%" stopColor="rgba(255,40,40,0.95)" />
            <stop offset="55%" stopColor="rgba(230,40,40,0.65)" />
            <stop offset="100%" stopColor="rgba(230,40,40,0)" />
          </radialGradient>
          <marker id="arrow-best" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="4.2" markerHeight="4.2" orient="auto-start-reverse">
            <path d="M 0 0 L 10 5 L 0 10 z" fill="#f59e0b" />
          </marker>
          <marker id="arrow-alt" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="4.6" markerHeight="4.6" orient="auto-start-reverse">
            <path d="M 0 0 L 10 5 L 0 10 z" fill="#38bdf8" />
          </marker>
        </defs>
        {squares}
        <g pointerEvents="none">{arrowNodes}</g>
        <g pointerEvents="none">{pieces}</g>
        {drag?.moved && (
          <image
            href={`${PIECE_BASE}${chess.get(drag.from)?.color}${chess.get(drag.from)?.type.toUpperCase()}.svg`}
            x={drag.x - CELL * 0.575}
            y={drag.y - CELL * 0.575}
            width={CELL * 1.15}
            height={CELL * 1.15}
            className="piece dragging"
            pointerEvents="none"
          />
        )}
      </svg>
      {promo && promoPiece && (
        <div className="promo-overlay" role="dialog" aria-label="Choose promotion piece">
          <div className="promo-card">
            <p>Promote to</p>
            <div className="promo-options">
              {(['q', 'r', 'b', 'n'] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  aria-label={`Promote to ${PIECE_NAMES[p]}`}
                  onClick={() => {
                    onMove(promo.from, promo.to, p)
                    setPromo(null)
                  }}
                >
                  <img src={`${PIECE_BASE}${promoColor}${p.toUpperCase()}.svg`} alt={PIECE_NAMES[p]} />
                </button>
              ))}
            </div>
            <button type="button" className="ghost small" onClick={() => setPromo(null)}>
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
