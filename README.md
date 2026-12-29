# Analysis Engine

A browser-based chess analysis engine powered by **Stockfish 17.1 WebAssembly**. Play both
sides manually — the engine never moves for you, it only analyzes the exact position on the board.

**Live site:** https://flexyfresh8-prog.github.io/analysis-engine/

![Analysis Engine](docs/screenshot.png)

## Features

- **Manual play for both colors.** Move White and Black yourself by clicking/dragging pieces,
  or by typing moves in **SAN** (`Nf3`, `exd5`, `O-O`, `e8=Q`) or **UCI** (`g1f3`, `e7e8q`).
- **Real Stockfish 17.1** running as WebAssembly inside a **Web Worker** — all calculation stays
  off the main UI thread and entirely in your browser. No server, no fake evaluation.
- **Configurable search:** fixed depth (4–24), thinking time (0.5–30 s), or unlimited with a
  manual **Stop** button.
- **MultiPV** analysis (1–5 lines): best move, candidate moves, centipawn and mate scores,
  principal variations, search depth, node count and nodes/second.
- **Auto-analysis** of the current position after every move (toggleable).
- **Board feedback:** legal-move dots, last-move highlight, check indication, best-move arrows,
  and a live evaluation bar.
- **Full game controls:** undo / redo, navigate the move list, reset, flip the board.
- **FEN & PGN:** import a FEN position, import a PGN game, export the game as PGN, copy the
  current FEN.
- **Responsive** layout for desktop, iPad Safari and mobile (pointer events, `touch-action: none`).

## Tech stack

- [React 18](https://react.dev/) + [TypeScript](https://www.typescriptlang.org/) + [Vite](https://vite.dev/)
- [chess.js](https://github.com/jhlywa/chess.js) for rules, SAN/UCI/FEN/PGN
- [Stockfish.js](https://github.com/nmrugg/stockfish.js) — the `stockfish-17.1-lite-single`
  WebAssembly build (single-threaded, so it runs on GitHub Pages without cross-origin isolation)
- [Vitest](https://vitest.dev/) for unit tests

## Development

```bash
npm install
npm run dev            # start the dev server
npm test               # run unit tests (rules, FEN/PGN, undo/redo, notation)
npm run verify:engine  # drive the real Stockfish WASM in Node (UCI, MultiPV, mate, stop)
npm run build          # type-check + production build into dist/
npm run preview        # preview the production build at /analysis-engine/
node scripts/smoke.mjs # headless-browser smoke test at the Pages base path (needs Playwright)
```

## Deployment

Deployment is automated with GitHub Actions (`.github/workflows/deploy.yml`). Every push to
`main` installs dependencies, runs the unit tests and the Stockfish verification, builds the app,
and publishes `dist/` to GitHub Pages. The Vite `base` is set to `/analysis-engine/` so all assets
resolve correctly under the project Pages URL.

## How the engine integration works

1. `src/lib/engine.ts` starts a classic Web Worker pointing at
   `public/stockfish/stockfish-17.1-lite-single-*.js` and speaks the **UCI protocol**
   (`uci`, `setoption`, `position fen …`, `go depth/movetime/infinite`, `stop`).
2. `info` lines are parsed for depth, seldepth, MultiPV index, score (cp/mate, normalized to
   White's perspective), nodes, nps, time and the PV; updates are throttled to keep the UI smooth.
3. `src/hooks/useEngine.ts` owns the worker lifecycle; `App.tsx` re-analyzes whenever the displayed
   FEN changes, so the engine always evaluates the exact position on the board.

## License & attribution

- Application source code: **MIT** (see `LICENSE`).
- **Stockfish** (the WASM engine in `public/stockfish/`): **GPL-3.0**, © the Stockfish authors.
  The full license text is included at `public/stockfish/COPYING.txt`. Stockfish source:
  https://github.com/official-stockfish/Stockfish and https://github.com/nmrugg/stockfish.js
- **chess.js**: BSD-2-Clause, © Jeff Hlywa and contributors.
- **Chess piece artwork** (`public/pieces/`): the *cburnett* set by Colin M. L. Burnett,
  **CC BY-SA 3.0**, sourced from the Lichess project.

Because the bundled Stockfish engine is GPL-3.0, redistributing the engine binary carries the
GPL-3.0 obligations for that component; the surrounding application code is MIT. See `NOTICE.md`.
