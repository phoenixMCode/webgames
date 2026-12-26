# Domino Letter Trail source ledger

The daily letter game reuses canonical entities and aliases from the local Collector topic banks. Each accepted answer carries a source URL from the entity's verified topic facts when available.

- Countries: the UN Statistics Division M49 regional classification and associated country records in `content/collector/v2/topics/world-geography.json`.
- Animals, household objects, sports, animated films and heritage sites: the corresponding topic JSON banks and their per-fact source URLs.
- Cities: 36 canonical city entities, including the original R-start pool and additional globally distributed cities. Names, entity identity and aliases link to Wikidata CC0 pages; the QIDs are recorded in `src/games/domino/chain.ts`.

Rarity labels are editorial estimates attached to canonical entities. They are not player-frequency measurements. Completing all three consecutive valid links earns the Domino-specific Special tier on the final answer; aliases do not create separate answers or awards.

Future route selection now evaluates each category sequence and starting letter against the actual local answer graph, preserving reachable paths and preferring wider branches. The two live dates (2026-12-25 and 2026-12-26) retain their prior anchors and category order. Letter chains can still have a single legal continuation at some branches because names are finite and letter endings are uneven; aliases are not counted as additional choices.
