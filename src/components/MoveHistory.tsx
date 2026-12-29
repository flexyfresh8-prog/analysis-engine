import { useEffect, useRef } from 'react'

interface MoveHistoryProps {
  moves: string[]
  cursor: number
  startFen: string
  onGoTo: (cursor: number) => void
}

interface Row {
  number: number
  white?: { san: string; index: number }
  black?: { san: string; index: number }
}

export function MoveHistory({ moves, cursor, startFen, onGoTo }: MoveHistoryProps) {
  const currentRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    currentRef.current?.scrollIntoView({ block: 'nearest' })
  }, [cursor])

  const [, turn, , , , fullmove] = startFen.split(' ')
  let number = Number(fullmove) || 1
  let side: 'w' | 'b' = turn === 'b' ? 'b' : 'w'
  const rows: Row[] = []
  moves.forEach((san, index) => {
    if (side === 'w') {
      rows.push({ number, white: { san, index } })
    } else {
      const last = rows[rows.length - 1]
      if (last && !last.black && last.number === number) last.black = { san, index }
      else rows.push({ number, black: { san, index } })
      number++
    }
    side = side === 'w' ? 'b' : 'w'
  })

  const cell = (entry?: { san: string; index: number }) => {
    if (!entry) return <span className="mh-empty">…</span>
    const active = cursor === entry.index + 1
    const future = entry.index >= cursor
    return (
      <button
        type="button"
        ref={active ? currentRef : undefined}
        className={`mh-move${active ? ' active' : ''}${future ? ' future' : ''}`}
        onClick={() => onGoTo(entry.index + 1)}
      >
        {entry.san}
      </button>
    )
  }

  return (
    <section className="card history-card">
      <h2>Moves</h2>
      {moves.length === 0 ? (
        <p className="muted empty-note">No moves yet. Play on the board or type a move — you control both sides.</p>
      ) : (
        <ol className="mh-list">
          {rows.map((row) => (
            <li key={`${row.number}-${row.white?.index ?? 'b'}`}>
              <span className="mh-num">{row.number}.</span>
              {cell(row.white)}
              {cell(row.black)}
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}
