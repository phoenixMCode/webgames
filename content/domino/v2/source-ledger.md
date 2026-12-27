# Domino Letter Trail source ledger

The daily letter game reuses canonical entities and aliases from the local Collector topic banks. Each accepted answer carries a source URL from the entity's verified topic facts when available.

- Countries: the UN Statistics Division M49 regional classification and associated country records in `content/collector/v2/topics/world-geography.json`.
- Animals, household objects, sports, animated films and heritage sites: the corresponding topic JSON banks and their per-fact source URLs.
- Cities: future typed-chain puzzles use an offline GeoNames city bank; the 36 original Wikidata city entity IDs and source identities remain stable in the Dec 25–26 legacy bank. Existing submitted scores are read from saved progress and are not recomputed from the current tier metadata.

Rarity labels are editorial estimates attached to canonical entities. They are not player-frequency measurements. Completing all three consecutive valid links earns the Domino-specific Special tier on the final answer; aliases do not create separate answers or awards.

Future route selection now evaluates each category sequence and starting letter against the actual local answer graph, preserving reachable paths and preferring wider branches. The two live dates (2026-12-25 and 2026-12-26) retain their prior anchors and category order. Letter chains can still have a single legal continuation at some branches because names are finite and letter endings are uneven; aliases are not counted as additional choices.

GeoNames offline cities5000 derivative

- `geonames-cities.json` is generated from GeoNames `cities5000.zip` (70,285 source records), deduplicated to 64,189 distinct ASCII city names. It is stored in 26 initial-letter buckets as compact tuples of GeoNames ID, ASCII name, an empty reserved alias field, and the precomputed editorial size tier. City entries link to their GeoNames record; answer normalization handles accent and punctuation variants.
- Source dataset: [GeoNames export](https://www.geonames.org/export/); [GeoNames terms](https://www.geonames.org/about.html), CC BY 4.0. Required credit: GeoNames. The dataset is “as is.”
- Domino estimates city answer rarity from local listed population bands (>=1M Common, >=300k Uncommon, >=100k Rare, below 100k Deep Cut). This is an editorial city-size proxy only, not player-answer frequency or a claim that larger means more popular.

## Focused answer breadth revision — 2026-12-26

- The offline city bank has 64,189 distinct ASCII answer names from GeoNames `cities5000`; duplicates are collapsed by name, not counted through aliases. Existing `city-01`–`city-36` records keep their IDs and remain the isolated bank for Dec 25–26 saved routes. New future entries use GeoNames IDs and cite their individual GeoNames records.
- `chain.ts` indexes all city names in memory by starting letter. Future typed-chain puzzles are selected from broad category patterns only when every reachable first answer has at least five distinct eligible next answers and every reachable second answer has at least five final answers. The active validator checks this exact eligibility rule and reports a conservative complete-route lower bound; it does not enumerate the huge Cartesian set of city routes.
- City tier labels use source population bands as a clearly described city-size editorial estimate. Rome and Riyadh both land in Common. No player popularity or answer-frequency data is claimed.
- The curated Wikidata city entities retain a Common editorial tier for familiar major capitals and cities (including London Q84, Paris Q90, Tokyo Q1490 and Rome Q220); each legacy city keeps its own Wikidata identity and source instead of inheriting a tier from a same-name GeoNames homonym. Paris, France and London, UK/England are qualified aliases for those entities; Paris, Texas and London, Canada are not aliases. This is a familiarity judgment, not a player-frequency statistic.
- The curated answer-tier correction does not rerank the existing 14-day anchor schedule; route-anchor eligibility remains frozen to its prior source-tier pool. Submitted result records and scores are unchanged.
- Future routes are fully typed last-letter chains. The active validator reports at least five distinct reachable choices for each subsequent prompt on every checked future route; the lower bound is at least 625 complete routes even on country-heavy patterns. Legacy 2026-12-25/26 routes retain the old acceptance bank and scores.
- Future selector deterministically rotates across eligible patterns, starting letters, and familiar anchors, preferring at least 20 first choices while retaining the 5/5 downstream floor. It includes city-to-animal/object/sport/film/heritage-to-city patterns when their sourced banks meet those floors. A 14-day regression requires at least five distinct anchors, at least four patterns, and no repeated consecutive anchor.
- GeoNames expansion increases the production entry bundle to 2.47 MB (about 734 KB gzip); keep this load cost visible for a later data-splitting follow-up.
- Domino's animal and object banks also inherit the expanded source-backed Collector catalogs. No answer-pool edit changes existing dated route anchors, legacy route records, or saved score totals.
