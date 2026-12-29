import { useCallback, useEffect, useRef, useState } from 'react'
import { StockfishEngine, type AnalyzeOptions, type EngineSnapshot } from '../lib/engine'

const WORKER_URL = `${import.meta.env.BASE_URL}stockfish/stockfish-17.1-lite-single-03e3232.js`

const INITIAL: EngineSnapshot = {
  status: 'loading',
  name: 'Stockfish 17.1',
  lines: [],
  bestmove: null,
  fen: null,
  error: null,
}

export function useEngine() {
  const [snapshot, setSnapshot] = useState<EngineSnapshot>(INITIAL)
  const [generation, setGeneration] = useState(0)
  const engineRef = useRef<StockfishEngine | null>(null)

  useEffect(() => {
    const engine = new StockfishEngine(WORKER_URL, setSnapshot)
    engineRef.current = engine
    engine.start()
    return () => {
      engine.destroy()
      engineRef.current = null
    }
  }, [generation])

  const analyze = useCallback((fen: string, options: AnalyzeOptions) => {
    engineRef.current?.analyze(fen, options)
  }, [])

  const stop = useCallback(() => {
    engineRef.current?.stop()
  }, [])

  const restart = useCallback(() => {
    setSnapshot(INITIAL)
    setGeneration((g) => g + 1)
  }, [])

  return { snapshot, generation, analyze, stop, restart }
}
