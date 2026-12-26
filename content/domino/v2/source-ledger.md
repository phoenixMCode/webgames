# Domino Letter Trail source ledger

The daily letter game reuses canonical entities and aliases from the local Collector topic banks. Each accepted answer carries a source URL from the entity's verified topic facts when available.

- Countries: the UN Statistics Division M49 regional classification and associated country records in `content/collector/v2/topics/world-geography.json`.
- Animals, household objects, sports, animated films and heritage sites: the corresponding topic JSON banks and their per-fact source URLs.
- Cities in the R-start pool: Wikidata entity pages (CC0 data), including the city QIDs recorded in `src/games/domino/chain.ts`.

Rarity labels are editorial estimates attached to canonical entities. They are not player-frequency measurements. Completing all three consecutive valid links earns the Domino-specific Special tier on the final answer; aliases do not create separate answers or awards.
