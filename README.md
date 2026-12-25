# Daily Puzzle Hub

Collector is a static React + TypeScript daily game. Each UTC day has three rounds on different topics. For each round, players type three distinct answers that together cover five traits. Feedback appears only after submission, and solved answers reveal sourced facts. No gameplay API, account, or paid service is used.

## Run locally

```sh
npm install
npm run dev
```

## Content and checks

- Daily schedules are in `content/collector/v2/days.json`; topic answer banks, aliases, traits, fact explanations, and sources are in `content/collector/v2/topics/`.
- `npm run validate:puzzles` checks the 21-round schedule, distinct daily topics, source-backed facts, alias collisions, five traits, and the exhaustive count of valid trios for each round. The current answer banks yield 13–30 winning trios per round.
- `npm test` runs rule, submission, retry, persistence, rollover, and interface tests.
- `npm run build` type-checks and builds the static site.
- Progress is stored in this browser under a versioned local-storage key and is partitioned by UTC date.

The supplied pixel-art branding and assets remain under `public/assets/collector/`.

## Cloudflare Pages

Build command: `npm run build`  
Output directory: `dist`

The app is a static site and does not need a Worker or Pages Function.
