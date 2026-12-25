# Daily Puzzle Hub

Daily Puzzle Hub is a static React + TypeScript game with Collector, Domino, and Footnote. Collector has three rounds per UTC day; players choose three distinct answers and score up to five unique traits per round. Domino builds a sourced four-stop route between fixed endpoints. Footnote finds a curated fact shared by three clues. All games store progress locally and work without gameplay APIs, accounts, or paid services.

## Run locally

```sh
npm install
npm run dev
```

## Content and checks

- Collector schedules are in `content/collector/v2/days.json`; topic answer banks, aliases, traits, explanations, and sources are in `content/collector/v2/topics/`. Domino and Footnote puzzles and source ledgers are in `content/domino/` and `content/footnote/`.
- `npm run validate:puzzles` checks the 45-round Collector schedule, distinct daily topics, source-backed facts, alias collisions, five traits, neutral answers, and 12–40 valid trios per round. It also validates every Domino route step and every Footnote clue and accepted phrasing.
- `npm test` runs answer resolution, scoring, validation, persistence, rollover, keyboard, touch-selection, and interface tests.
- `npm run test:e2e` checks the complete three-round flow in desktop Chromium and iPhone 14 emulation.
- `npm run lint` runs ESLint over the application, scripts, and browser tests.
- `npm run build` type-checks and builds the static site.
- Progress is stored in this browser under a versioned local-storage key and partitioned by UTC date.

The supplied pixel-art branding and assets remain under `public/assets/collector/`.

## Cloudflare Pages

Build command: `npm run build`  
Output directory: `dist`

The app is a static site and does not need a Worker or Pages Function.
