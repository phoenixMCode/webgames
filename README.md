# Daily Puzzle Hub

The first milestone is a static Collector playtest: seven UTC-dated, versioned puzzles; no accounts, API, database, ads, or leaderboard. Puzzle answers ship in the client bundle, so this build is for a casual playtest rather than competitive use. Progress stays in local storage. The optional scorecard and feedback exports are copied only when the player asks.

## Run locally

```sh
npm install
npm run dev
```

The current seven-day schedule begins 2026-12-25 UTC. Outside those dates, the app opens the first puzzle as a practice round and does not count it toward the streak.

## Content and validation

- Puzzle content lives in `content/collector/v1/` and is versioned independently from app code.
- Planet card art and the Collector theme assets are from `Daily_Puzzle_Hub_Asset_Pack.zip` and live in `public/assets/collector/`.
- Each fact has a player-facing explanation and a NASA source link.
- `npm run validate:puzzles` enumerates all distinct three-planet combinations, checks source-backed attributes, and verifies the tutorial fixture has six winning trios.

## Cloudflare Pages

Build command: `npm run build`  
Output directory: `dist`  
No Worker or Pages Function is required for this pilot. Do not publish until the playtest scope and content are reviewed.
