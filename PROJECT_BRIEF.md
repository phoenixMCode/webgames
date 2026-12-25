# Daily Puzzle Hub — planning brief

Goal: a mobile-first daily browser game hub that can earn ad revenue with negligible initial running costs. Start with planning, not production implementation. Working game names are provisional and must be checked before launch.

## Games
- Domino: five distinct category prompts. Each accepted answer must begin with the last letter of the previous answer. Rarity bonuses reward uncommon valid answers; prevent a randomly generated prompt chain with no possible completion.
- Collector: daily collection of three real-world entities collectively covering five attributes. Every required attribute must be supported by verified data; multiple solutions are encouraged. Avoid invalid or impossible puzzles.
- Footnote: find a surprising factual connection shared by three seemingly unrelated things. Accept multiple verified connections and aliases. Offer an unrecognized-answer review flow instead of rejecting valid discoveries permanently.

## Proposed architecture
React + TypeScript + Vite; static assets on Cloudflare Pages; Cloudflare Workers for answer checking and results; indexed D1 for answer bank, aliases, attributes, puzzles, and score aggregates. GitHub source control. One domain, shared game shell, no mandatory registration. Store local streaks in browser. Use UTC date or define a consistent daily reset. Use source-backed local data (Wikidata CC0 plus curated primary sources); generate/review 30–60 days of puzzles offline. No pay-per-guess LLM, no external lookups on the gameplay hot path, no unbounded logging. Verify actual rarity from aggregate responses when there is sufficient data; use transparent provisional tiers until then. Do not expose future answers through client bundles. Provide spoiler-free scorecards, accessibility, fast mobile loading, and clear instructions.

## Monetization and cost
Start with Cloudflare free tier; static requests unlimited, Workers free 100,000 requests/day, D1 free 5M row reads/day and 100K writes/day, 5 GB storage. Paid Workers starts at US$5/mo; domain extra. Rates may change. Do not buy domains, upgrade services, deploy publicly or enable ads in planning. Google AdSense after quality review and approval; reserved, nonintrusive ad slots separated from game controls, privacy notice and required consent, ads.txt, no artificial refresh. Model traffic/revenue as scenarios, not guaranteed earnings. Include abuse controls and rate limits; verify current provider terms and spend protections before launch.

Sources:
- https://developers.cloudflare.com/workers/platform/pricing/
- https://developers.cloudflare.com/d1/platform/pricing/
- https://developers.cloudflare.com/pages/functions/pricing/
- https://www.wikidata.org/wiki/Wikidata:Licensing
- https://support.google.com/adsense/answer/9724
- https://support.google.com/adsense/answer/1346295
- https://support.google.com/adsense/answer/112030

## Requested planning deliverables
1. Define exact game rules, UI flows, scoring, edge cases, and example puzzles for each game.
2. Define reusable modules, directory map, SQL schema, API contracts, data collection/editorial workflow, answer validation and test plan.
3. Compare cost and performance with plausible traffic and ads scenarios; plan compliance, security, and abuse protection.
4. Produce implementation milestones, prioritizing the Collector playtest, then Footnote, then a redesigned Domino (see originality check below).
5. Identify decisions requiring the owner. Keep plans concise and implementable. Save concise documents locally; no production code yet.
6. Follow the token-budget checkpoint practice: if work may not fit, create/update local agentunfinishedwork.md early with prompt, completed work, checks, remaining steps, blockers, next action. Do not commit it.

## Originality check and recommended pilot (December 25, 2026)
The Domino concept overlaps closely with Chainlet: five daily categories, previous-answer final-letter constraint, and rarity scoring. Do not build that version as-is. Retain Domino as a working title and explore a distinctive mechanic, e.g. a route between fixed endpoints with limited wildcard or cross-category constraints. Footnote also has adjacent competitors (Reasondle and Triple Link); test whether a three-way factual connection with verified explanations feels distinct. Collector appears more differentiated in this limited scan; originality is not guaranteed.

Revised recommended order: Collector first, Footnote next, then redesigned Domino. The first milestone is a seven-puzzle static Collector playtest with versioned local puzzle files, local progress/streaks, a mobile-friendly UI, and spoiler-free share cards. No accounts, paid APIs, ads, database, or competitive leaderboard at pilot stage. Public client answers are inspectable, so keep it a casual playtest. Assess completion rate, enjoyment, replay intent and ambiguity before building a backend. The earlier architecture remains a possible later-stage option, not a requirement for the pilot.

Collector tutorial/acceptance fixture: select exactly three distinct planets to cover five tags: terrestrial (1), no natural moon (2), retrograde spin (4), gas giant (8), ice giant (16). Mercury=3, Venus=7, Earth=1, Mars=1, Jupiter=8, Saturn=8, Uranus=20, Neptune=16. Of 56 distinct trios, six cover all five tags. Venus + Saturn + Neptune succeeds; Mercury + Saturn + Neptune covers 4/5, missing retrograde spin. Reject duplicate choices; display names and a sourced explanation, not masks. Exhaustively verify each planned puzzle is solvable before release.

References:
- https://www.reddit.com/r/WebGames/comments/1xnzpqw/chainlet_a_daily_wordchain_game_where_the_rarest/
- https://browsergamestop.com/games/chainlet
- https://reasondle.com/
- https://cluemorning.com/games/triple-link/
- https://science.nasa.gov/solar-system/planets/
- https://science.nasa.gov/solar-system/solar-system-facts/
- https://science.nasa.gov/uranus/facts/
