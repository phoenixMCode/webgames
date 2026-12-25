# Daily Puzzle Hub

Collector is a static React + TypeScript daily game. Each UTC day has three rounds on different topics. Players search a topic bank and choose three distinct answers; one submission scores one point for each unique trait matched, up to five points per round and 15 per day. Suggestions contain no scoring metadata. Submitted answers lock, matched and missed traits appear, and matched facts link to their sources. No gameplay API, account, or paid service is used.

## Run locally

```sh
npm install
npm run dev
```

## Content and checks

- Daily schedules are in `content/collector/v2/days.json`; topic answer banks, aliases, traits, fact explanations, and sources are in `content/collector/v2/topics/`.
- `npm run validate:puzzles` checks the 21-round schedule, distinct daily topics, source-backed facts, alias collisions, five traits, nonmatching bank entries, and the exhaustive count of valid trios for each round.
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
