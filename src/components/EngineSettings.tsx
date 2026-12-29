export interface EngineSettingsState {
  mode: 'depth' | 'time' | 'infinite'
  depth: number
  movetime: number
  multipv: number
  auto: boolean
  arrows: boolean
}

export const DEFAULT_SETTINGS: EngineSettingsState = {
  mode: 'depth',
  depth: 16,
  movetime: 2000,
  multipv: 3,
  auto: true,
  arrows: true,
}

interface EngineSettingsProps {
  settings: EngineSettingsState
  onChange: (next: EngineSettingsState) => void
}

export function EngineSettings({ settings, onChange }: EngineSettingsProps) {
  const set = <K extends keyof EngineSettingsState>(key: K, value: EngineSettingsState[K]) =>
    onChange({ ...settings, [key]: value })

  return (
    <section className="card settings-card">
      <h2>Engine settings</h2>
      <div className="settings-grid">
        <label className="field">
          <span>Search limit</span>
          <select
            value={settings.mode}
            onChange={(e) => set('mode', e.target.value as EngineSettingsState['mode'])}
          >
            <option value="depth">Fixed depth</option>
            <option value="time">Thinking time</option>
            <option value="infinite">Unlimited (manual stop)</option>
          </select>
        </label>

        {settings.mode === 'depth' && (
          <label className="field">
            <span>Depth · {settings.depth}</span>
            <input
              type="range"
              min={4}
              max={24}
              step={1}
              value={settings.depth}
              onChange={(e) => set('depth', Number(e.target.value))}
            />
          </label>
        )}

        {settings.mode === 'time' && (
          <label className="field">
            <span>Time per move</span>
            <select value={settings.movetime} onChange={(e) => set('movetime', Number(e.target.value))}>
              <option value={500}>0.5 seconds</option>
              <option value={1000}>1 second</option>
              <option value={2000}>2 seconds</option>
              <option value={5000}>5 seconds</option>
              <option value={10000}>10 seconds</option>
              <option value={30000}>30 seconds</option>
            </select>
          </label>
        )}

        <label className="field">
          <span>Candidate lines (MultiPV)</span>
          <select value={settings.multipv} onChange={(e) => set('multipv', Number(e.target.value))}>
            {[1, 2, 3, 4, 5].map((n) => (
              <option key={n} value={n}>
                {n} line{n > 1 ? 's' : ''}
              </option>
            ))}
          </select>
        </label>

        <label className="switch">
          <input
            type="checkbox"
            checked={settings.auto}
            onChange={(e) => set('auto', e.target.checked)}
          />
          <span className="track" aria-hidden="true" />
          <span>Auto-analyze after every move</span>
        </label>

        <label className="switch">
          <input
            type="checkbox"
            checked={settings.arrows}
            onChange={(e) => set('arrows', e.target.checked)}
          />
          <span className="track" aria-hidden="true" />
          <span>Show best-move arrows</span>
        </label>
      </div>
    </section>
  )
}
