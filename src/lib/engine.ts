export interface EngineScore {
  type: 'cp' | 'mate'
  /** Always from White's point of view. */
  value: number
}

export interface EngineLine {
  multipv: number
  depth: number
  seldepth: number
  score: EngineScore
  nodes: number
  nps: number
  time: number
  hashfull: number
  pv: string[]
}

export type EngineStatus = 'loading' | 'ready' | 'analyzing' | 'error'

export interface EngineSnapshot {
  status: EngineStatus
  name: string
  lines: EngineLine[]
  bestmove: string | null
  fen: string | null
  error: string | null
}

export interface AnalyzeOptions {
  depth?: number
  movetime?: number
  infinite?: boolean
  multipv: number
}

interface Job {
  fen: string
  options: AnalyzeOptions
}

const INFO_FLUSH_MS = 90

/**
 * Thin UCI client around the Stockfish WASM Web Worker. All search work
 * happens inside the worker; this class only parses protocol lines.
 */
export class StockfishEngine {
  private worker: Worker | null = null
  private snapshot: EngineSnapshot = {
    status: 'loading',
    name: 'Stockfish',
    lines: [],
    bestmove: null,
    fen: null,
    error: null,
  }
  private pendingJob: Job | null = null
  private activeJob: Job | null = null
  private searching = false
  private ready = false
  private flushTimer: ReturnType<typeof setTimeout> | null = null
  private dirty = false
  private destroyed = false

  constructor(
    private workerUrl: string,
    private onChange: (snapshot: EngineSnapshot) => void,
  ) {}

  start(): void {
    try {
      this.worker = new Worker(this.workerUrl)
    } catch (err) {
      this.fail(`Could not start engine worker: ${String(err)}`)
      return
    }
    this.worker.onmessage = (event: MessageEvent) => {
      const data = event.data
      if (typeof data === 'string') {
        for (const line of data.split('\n')) this.handleLine(line.trim())
      } else if (data && typeof data.line === 'string') {
        this.handleLine(data.line.trim())
      }
    }
    this.worker.onerror = (event) => {
      this.fail(`Engine worker error: ${event.message || 'unknown error'}`)
    }
    this.send('uci')
  }

  analyze(fen: string, options: AnalyzeOptions): void {
    if (this.destroyed || this.snapshot.status === 'error') return
    this.pendingJob = { fen, options }
    if (!this.ready) return
    if (this.searching) {
      this.send('stop')
      return
    }
    this.startPending()
  }

  stop(): void {
    this.pendingJob = null
    if (this.searching) this.send('stop')
  }

  destroy(): void {
    this.destroyed = true
    if (this.flushTimer) clearTimeout(this.flushTimer)
    this.worker?.terminate()
    this.worker = null
  }

  private startPending(): void {
    const job = this.pendingJob
    this.pendingJob = null
    if (!job) return
    this.activeJob = job
    this.searching = true
    this.snapshot = {
      ...this.snapshot,
      status: 'analyzing',
      lines: [],
      bestmove: null,
      fen: job.fen,
    }
    this.emit()
    this.send(`setoption name MultiPV value ${job.options.multipv}`)
    this.send(`position fen ${job.fen}`)
    let go = 'go'
    if (job.options.infinite) go += ' infinite'
    else if (job.options.movetime) go += ` movetime ${job.options.movetime}`
    else go += ` depth ${job.options.depth ?? 16}`
    this.send(go)
  }

  private handleLine(line: string): void {
    if (!line) return
    if (line.startsWith('id name ')) {
      this.snapshot = { ...this.snapshot, name: line.slice(8) }
      this.scheduleFlush()
      return
    }
    if (line === 'uciok') {
      this.send('setoption name Hash value 32')
      this.send('isready')
      return
    }
    if (line === 'readyok') {
      this.ready = true
      this.snapshot = { ...this.snapshot, status: 'ready' }
      this.emit()
      if (this.pendingJob) this.startPending()
      return
    }
    if (line.startsWith('bestmove')) {
      this.searching = false
      const parts = line.split(/\s+/)
      const best = parts[1] && parts[1] !== '(none)' ? parts[1] : null
      this.snapshot = { ...this.snapshot, status: 'ready', bestmove: best }
      this.emit()
      if (this.pendingJob) this.startPending()
      return
    }
    if (line.startsWith('info ') && line.includes(' pv ')) {
      const info = this.parseInfo(line)
      if (!info || !this.searching) return
      const lines = this.snapshot.lines.filter((l) => l.multipv !== info.multipv)
      lines.push(info)
      lines.sort((a, b) => a.multipv - b.multipv)
      this.snapshot = { ...this.snapshot, lines }
      this.scheduleFlush()
    }
  }

  private parseInfo(line: string): EngineLine | null {
    const tokens = line.split(/\s+/)
    let depth = 0
    let seldepth = 0
    let multipv = 1
    let nodes = 0
    let nps = 0
    let time = 0
    let hashfull = 0
    let score: EngineScore | null = null
    let pv: string[] = []
    const turn = this.activeJob?.fen.split(' ')[1] === 'b' ? 'b' : 'w'
    for (let i = 1; i < tokens.length; i++) {
      switch (tokens[i]) {
        case 'depth':
          depth = Number(tokens[++i])
          break
        case 'seldepth':
          seldepth = Number(tokens[++i])
          break
        case 'multipv':
          multipv = Number(tokens[++i])
          break
        case 'nodes':
          nodes = Number(tokens[++i])
          break
        case 'nps':
          nps = Number(tokens[++i])
          break
        case 'time':
          time = Number(tokens[++i])
          break
        case 'hashfull':
          hashfull = Number(tokens[++i])
          break
        case 'score': {
          const kind = tokens[++i]
          const raw = Number(tokens[++i])
          const signed = turn === 'b' ? -raw : raw
          if (kind === 'cp') score = { type: 'cp', value: signed }
          else if (kind === 'mate') score = { type: 'mate', value: signed }
          // Skip lowerbound/upperbound markers.
          if (tokens[i + 1] === 'lowerbound' || tokens[i + 1] === 'upperbound') i++
          break
        }
        case 'pv':
          pv = tokens.slice(i + 1)
          i = tokens.length
          break
        default:
          break
      }
    }
    if (!score || pv.length === 0) return null
    return { multipv, depth, seldepth, score, nodes, nps, time, hashfull, pv }
  }

  private scheduleFlush(): void {
    this.dirty = true
    if (this.flushTimer) return
    this.flushTimer = setTimeout(() => {
      this.flushTimer = null
      if (this.dirty && !this.destroyed) {
        this.dirty = false
        this.emit()
      }
    }, INFO_FLUSH_MS)
  }

  private emit(): void {
    if (this.destroyed) return
    this.dirty = false
    this.onChange({ ...this.snapshot, lines: [...this.snapshot.lines] })
  }

  private fail(message: string): void {
    this.searching = false
    this.ready = false
    this.snapshot = { ...this.snapshot, status: 'error', error: message }
    this.emit()
  }

  private send(command: string): void {
    this.worker?.postMessage(command)
  }
}
