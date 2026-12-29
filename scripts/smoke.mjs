#!/usr/bin/env node
/**
 * Browser smoke test: serves the production build at the GitHub Pages base
 * path (/analysis-engine/) and drives the real UI + Stockfish Web Worker in
 * headless Chromium. Proves the engine loads, analyzes the displayed position,
 * and that manual moves for both sides, undo/redo and FEN controls work.
 */
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'
import { execSync } from 'node:child_process'

const require = createRequire(import.meta.url)

function loadPlaywright() {
  try {
    return require('playwright')
  } catch {
    /* fall through to global install */
  }
  const globalRoot = execSync('npm root -g', { encoding: 'utf8' }).trim()
  return require(path.join(globalRoot, 'playwright'))
}
const { chromium } = loadPlaywright()

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const dist = path.join(root, 'dist')
const BASE = '/analysis-engine/'
const PORT = 4319

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.wasm': 'application/wasm',
  '.svg': 'image/svg+xml',
  '.json': 'application/json',
  '.txt': 'text/plain; charset=utf-8',
}

const server = http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0])
  if (!url.startsWith(BASE)) {
    res.writeHead(404).end('not found')
    return
  }
  let rel = url.slice(BASE.length)
  if (rel === '' || rel.endsWith('/')) rel += 'index.html'
  const file = path.join(dist, rel)
  if (!file.startsWith(dist) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    res.writeHead(404).end('not found')
    return
  }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' })
  fs.createReadStream(file).pipe(res)
})

const results = []
function check(name, ok, detail = '') {
  results.push({ name, ok })
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`)
}

await new Promise((r) => server.listen(PORT, r))
const browser = await chromium.launch({ args: ['--no-sandbox'] })
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } })

const consoleErrors = []
page.on('console', (msg) => {
  if (msg.type() === 'error') consoleErrors.push(msg.text())
})
page.on('pageerror', (err) => consoleErrors.push(String(err)))

try {
  await page.goto(`http://localhost:${PORT}${BASE}`, { waitUntil: 'load', timeout: 30000 })
  await page.waitForSelector('.board-svg', { timeout: 15000 })
  check('App loads at Pages base path', true, BASE)
  check('Board renders 64 squares', (await page.locator('.board-svg rect').count()) >= 64)

  // Engine initializes and analyzes the starting position automatically.
  await page.waitForFunction(
    () => document.querySelectorAll('.pv-list li .pv-moves').length > 0,
    { timeout: 60000 },
  )
  const bestMove = (await page.locator('.best-move strong').textContent())?.trim()
  check('Stockfish analyzes start position', Boolean(bestMove && bestMove !== '…'), `best move ${bestMove}`)
  const evalText = (await page.locator('.big-eval').textContent())?.trim()
  check('Evaluation displayed', Boolean(evalText && evalText !== '—'), evalText)
  check('Best-move arrow drawn', (await page.locator('.board-svg line[marker-end]').count()) >= 1)

  // Confirm the engine is analyzing the EXACT displayed position (start FEN).
  const startFenOk = await page.evaluate(() =>
    document.querySelector('.io-card input.mono')?.value.startsWith('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w'),
  )
  check('Displayed FEN is the start position', Boolean(startFenOk))

  // Helper: click a board square by algebraic name (white orientation).
  const clickSquare = async (square) => {
    const box = await page.locator('.board-svg').boundingBox()
    const file = 'abcdefgh'.indexOf(square[0])
    const rank = Number(square[1])
    const vbX = file * 100 + 50
    const vbY = (8 - rank) * 100 + 50
    await page.mouse.click(box.x + (vbX / 800) * box.width, box.y + (vbY / 800) * box.height)
  }

  // Manual move for WHITE by clicking e2 then e4.
  await clickSquare('e2')
  await clickSquare('e4')
  await page.waitForFunction(() => document.querySelector('.mh-move')?.textContent === 'e4', { timeout: 5000 })
  check('Manual white move via board (e2→e4)', true)

  // Engine must re-analyze the NEW position (black to move).
  await page.waitForFunction(
    () => document.querySelector('.io-card input.mono')?.value.includes(' b '),
    { timeout: 5000 },
  )
  await page.waitForFunction(
    () => document.querySelectorAll('.pv-list li .pv-moves').length > 0,
    { timeout: 30000 },
  )
  check('Engine re-analyzes after white move', true)

  // Manual move for BLACK via the SAN/UCI input.
  await page.fill('.move-form input', 'e7e5')
  await page.click('.move-form button[type=submit]')
  await page.waitForFunction(
    () => [...document.querySelectorAll('.mh-move')].some((b) => b.textContent === 'e5'),
    { timeout: 5000 },
  )
  check('Manual black move via UCI input (e7e5)', true)

  // SAN input for white.
  await page.fill('.move-form input', 'Nf3')
  await page.click('.move-form button[type=submit]')
  await page.waitForFunction(
    () => [...document.querySelectorAll('.mh-move')].some((b) => b.textContent === 'Nf3'),
    { timeout: 5000 },
  )
  check('SAN input move (Nf3)', true)

  // Illegal move is rejected with an error message.
  await page.fill('.move-form input', 'Ke2')
  await page.click('.move-form button[type=submit]')
  await page.waitForSelector('.move-error.show', { timeout: 5000 })
  check('Illegal move rejected with message', true)
  await page.fill('.move-form input', '')

  // Undo / redo navigate the position (the full line stays listed; the active
  // highlight and board FEN move). After 1.e4 e5 2.Nf3 it is black to move.
  const fenValue = () => page.locator('.io-card input.mono').inputValue()
  check('Position before undo is black to move', (await fenValue()).includes(' b '))
  await page.click('button[title="Undo (←)"]')
  await page.waitForFunction(
    () => document.querySelector('.io-card input.mono')?.value.includes(' w '),
    { timeout: 5000 },
  )
  const activeAfterUndo = (await page.locator('.mh-move.active').textContent())?.trim()
  check('Undo reverts board to earlier position', activeAfterUndo === 'e5', `active ${activeAfterUndo}`)
  await page.click('button[title="Redo (→)"]')
  await page.waitForFunction(
    () => document.querySelector('.io-card input.mono')?.value.includes(' b '),
    { timeout: 5000 },
  )
  const activeAfterRedo = (await page.locator('.mh-move.active').textContent())?.trim()
  check('Redo restores position', activeAfterRedo === 'Nf3', `active ${activeAfterRedo}`)

  // FEN import: load a mate-in-1 position and confirm the engine finds Re8#.
  const mateFen = '6k1/5ppp/8/8/8/8/5PPP/4R1K1 w - - 0 1'
  await page.fill('.io-card input.mono', mateFen)
  await page.click('.io-card .io-actions button.primary')
  await page.waitForFunction(
    (fen) => document.querySelector('.io-card input.mono')?.value === fen,
    mateFen,
    { timeout: 5000 },
  )
  await page.waitForFunction(
    () => {
      const el = document.querySelector('.best-move strong')
      return el && /Re8/.test(el.textContent)
    },
    { timeout: 45000 },
  )
  check('FEN import + engine finds mate-in-1 (Re8#)', true)
  const mateEval = (await page.locator('.big-eval').textContent())?.trim()
  check('Mate score shown in UI', /^#/.test(mateEval || ''), mateEval)

  // Copy FEN button works (clipboard permission granted).
  await page.click('.io-card .io-actions button.ghost')
  await page.waitForSelector('.io-message.ok', { timeout: 5000 })
  check('Copy FEN feedback shown', true)

  await page.screenshot({ path: path.join(root, 'screenshots', 'smoke-desktop.png'), fullPage: true })

  // Mobile viewport sanity (iPad / phone responsive layout).
  await page.setViewportSize({ width: 390, height: 844 })
  await page.waitForTimeout(400)
  const boardBox = await page.locator('.board-svg').boundingBox()
  check('Board fits mobile viewport', boardBox.width <= 390 && boardBox.width > 200, `${Math.round(boardBox.width)}px`)
  await page.screenshot({ path: path.join(root, 'screenshots', 'smoke-mobile.png'), fullPage: true })

  const realErrors = consoleErrors.filter(
    (e) => !/favicon|Download the React DevTools/i.test(e),
  )
  check('No console/page errors', realErrors.length === 0, realErrors.slice(0, 3).join(' | '))
} catch (err) {
  check('Smoke test completed without exception', false, String(err).split('\n')[0])
  await page.screenshot({ path: path.join(root, 'screenshots', 'smoke-failure.png'), fullPage: true }).catch(() => {})
} finally {
  await browser.close()
  server.close()
}

const failed = results.filter((r) => !r.ok)
console.log(`\n${results.length - failed.length}/${results.length} browser checks passed`)
process.exit(failed.length ? 1 : 0)
