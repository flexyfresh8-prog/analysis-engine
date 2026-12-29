#!/usr/bin/env node
/**
 * Verifies the genuine Stockfish 17.1 WASM engine in Node using the same
 * lite-single build that the browser Web Worker loads.
 */
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const require = createRequire(import.meta.url)
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
// Load the CommonJS engine from node_modules (the public copy lives under a
// "type": "module" package and would be misread as ESM). The WASM is identical.
const engineJs = path.join(root, 'node_modules', 'stockfish', 'src', 'stockfish-17.1-lite-single-03e3232.js')
const engineWasm = path.join(root, 'public', 'stockfish', 'stockfish-17.1-lite-single-03e3232.wasm')

const INIT_ENGINE = require(engineJs)

function createEngine() {
  return new Promise((resolve, reject) => {
    const listeners = new Set()
    const module = {
      locateFile: (p) => (p.endsWith('.wasm') ? engineWasm : engineJs),
      listener: (line) => {
        for (const fn of listeners) fn(line)
      },
    }
    let factory
    try {
      factory = INIT_ENGINE()
    } catch (err) {
      reject(err)
      return
    }
    factory(module)
      .then(() => {
        const send = (cmd) =>
          setImmediate(() =>
            module.ccall('command', null, ['string'], [cmd], { async: /^go\b/.test(cmd) }),
          )
        resolve({
          send,
          onLine: (fn) => listeners.add(fn),
          offLine: (fn) => listeners.delete(fn),
        })
      })
      .catch(reject)
  })
}

function waitFor(engine, predicate, timeoutMs = 60000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      engine.offLine(handler)
      reject(new Error('Timed out waiting for engine output'))
    }, timeoutMs)
    const collected = []
    const handler = (line) => {
      collected.push(line)
      if (predicate(line, collected)) {
        clearTimeout(timer)
        engine.offLine(handler)
        resolve(collected)
      }
    }
    engine.onLine(handler)
  })
}

const results = []
function check(name, ok, detail) {
  results.push({ name, ok, detail })
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`)
}

const engine = await createEngine()

// 1. UCI handshake + version identification.
const uciLines = waitFor(engine, (l) => l === 'uciok')
engine.send('uci')
const uci = await uciLines
const idLine = uci.find((l) => l.startsWith('id name')) || ''
check('UCI handshake', true, idLine)
check('Stockfish identity', /stockfish/i.test(idLine), idLine)

// 2. Search the start position: real nodes, nps, depth and a legal best move.
const startSearch = waitFor(engine, (l) => l.startsWith('bestmove'), 90000)
engine.send('position startpos')
engine.send('go depth 14')
const startLines = await startSearch
const startInfos = startLines.filter((l) => l.startsWith('info') && l.includes(' pv '))
const lastInfo = startInfos[startInfos.length - 1] || ''
const bestmove = (startLines.find((l) => l.startsWith('bestmove')) || '').split(/\s+/)[1]
const nodes = Number((lastInfo.match(/\bnodes (\d+)/) || [])[1] || 0)
const nps = Number((lastInfo.match(/\bnps (\d+)/) || [])[1] || 0)
const depth = Number((lastInfo.match(/\bdepth (\d+)/) || [])[1] || 0)
check('Start position search', /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(bestmove || ''), `bestmove ${bestmove}`)
check('Real calculation (nodes/nps/depth)', nodes > 10000 && nps > 10000 && depth >= 14, `depth ${depth}, nodes ${nodes}, nps ${nps}`)

// 3. Exact-position analysis: mate-in-1 FEN must produce Re8# with a mate score.
const mateFen = '6k1/5ppp/8/8/8/8/5PPP/4R1K1 w - - 0 1'
const mateSearch = waitFor(engine, (l) => l.startsWith('bestmove'), 90000)
engine.send(`position fen ${mateFen}`)
engine.send('go depth 16')
const mateLines = await mateSearch
const mateBest = (mateLines.find((l) => l.startsWith('bestmove')) || '').split(/\s+/)[1]
const mateInfo = [...mateLines].reverse().find((l) => l.includes('score mate')) || ''
check('Analyzes the given FEN (mate-in-1)', mateBest === 'e1e8', `bestmove ${mateBest}`)
check('Mate score reported', /score mate 1\b/.test(mateInfo), mateInfo.match(/score mate -?\d+/)?.[0] || 'none')

// 4. MultiPV: three distinct candidate lines.
const mpvSearch = waitFor(engine, (l) => l.startsWith('bestmove'), 90000)
engine.send('setoption name MultiPV value 3')
engine.send('position startpos')
engine.send('go depth 12')
const mpvLines = await mpvSearch
const pvIds = new Set(
  mpvLines
    .filter((l) => l.startsWith('info') && l.includes(' multipv '))
    .map((l) => (l.match(/multipv (\d+)/) || [])[1]),
)
check('MultiPV candidates', pvIds.has('1') && pvIds.has('2') && pvIds.has('3'), `multipv ids: ${[...pvIds].join(',')}`)
engine.send('setoption name MultiPV value 1')

// 5. Thinking-time control: movetime 400ms finishes promptly.
const t0 = Date.now()
const timedSearch = waitFor(engine, (l) => l.startsWith('bestmove'), 30000)
engine.send('position startpos')
engine.send('go movetime 400')
await timedSearch
const elapsed = Date.now() - t0
check('Thinking time limit (movetime)', elapsed < 5000, `bestmove after ~${elapsed}ms`)

// 6. Stop command interrupts an infinite search.
const stopSearch = waitFor(engine, (l) => l.startsWith('bestmove'), 30000)
engine.send('position startpos')
engine.send('go infinite')
setTimeout(() => engine.send('stop'), 600)
await stopSearch
check('Stop interrupts search', true)

engine.send('quit')
const failed = results.filter((r) => !r.ok)
console.log(`\n${results.length - failed.length}/${results.length} engine checks passed`)
process.exit(failed.length ? 1 : 0)
