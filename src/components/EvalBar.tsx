interface EvalBarProps {
  percent: number
  label: string
  flipped: boolean
}

export function EvalBar({ percent, label, flipped }: EvalBarProps) {
  return (
    <div className="evalbar" aria-label={`Evaluation ${label}`} title={`Evaluation: ${label}`}>
      <div
        className="evalbar-fill"
        style={{ height: `${percent}%`, [flipped ? 'top' : 'bottom']: 0 }}
      />
      <span className={`evalbar-label ${flipped ? 'top' : 'bottom'}`}>{label}</span>
    </div>
  )
}
