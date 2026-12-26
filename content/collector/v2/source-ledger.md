# Collector v2 source ledger

Collector preserves its 2026-12-25 day and the existing answer banks. From 2026-12-26 UTC it rotates among broader world geography, familiar food and drink, common animals, everyday objects, familiar sports, animated films, and globally recognized landmarks. Each fact in the topic JSON carries its own HTTPS source URL; this ledger groups the sources by topic.

| Topic | Sources used | Claims supported |
| --- | --- | --- |
| World geography | Britannica country profiles | Country and continent locations, island-country status, coastlines, landlocked status, and tropical location |
| Food and drink | Britannica plant and food references | Fruit and vegetable classification, grain, dairy, drinks, baking, and familiar food properties |
| Animals | NOAA, Smithsonian, British Antarctic Survey, U.S. Fish and Wildlife Service, and Britannica | Mammal, bird, amphibian and insect groups; aquatic life, domestication, egg laying, flight, and wild status |
| Everyday objects | Britannica technology and reference entries | Reading, writing, timekeeping, transportation, wheels, electrical devices, communication, music, and eating utensils |
| Sports | IOC, IFAB, FIVB, ITF, BWF, MLB, FIH, World Aquatics, ISA, R&A, and World Athletics | Familiar sport forms, equipment, courts, fields, nets, water, and individual/team play |
| Landmarks and culture | UNESCO World Heritage Centre, U.S. National Park Service, and Britannica | Landmark locations, construction, use, historical period, and World Heritage status |
| Animated films | Official Disney movie pages, Pixar pages, and Academy Awards records | Studio, film release period, story setting, music, and awards |

The validator enumerates all three-answer combinations and checks at least 12 winning trios, a neutral distractor, HTTPS sources, distinct daily topics, and 45 UTC-dated rounds. It compares solution counts for similarly sized banks; the complete country registry naturally has far more combinations. Editorial source wording should still be reviewed before public promotion.

## World country registry expansion

The world-geography answer bank is a static snapshot of 195 country records. Country names, ISO alpha-2/alpha-3 codes, and UN continental-region classifications are aligned with the [UN M49 overview](https://unstats.un.org/unsd/methodology/m49/overview/). Common and official names, alternate spellings, and landlocked metadata are also derived from the [mledoze/countries dataset](https://github.com/mledoze/countries), distributed under the [Open Database License (ODbL)](https://opendatacommons.org/licenses/odbl/1-0/); this derived country registry is attributed here and shared under ODbL terms.

Territory-in-the-tropics facts are derived from the public-domain [Natural Earth Admin 0 country boundaries](https://www.naturalearthdata.com/downloads/50m-cultural-vectors/50m-admin-0-countries/) by checking whether country polygons intersect the latitudes between the Tropics of Cancer and Capricorn. Coastline facts use the same boundaries. Island-country facts use a curated list of countries whose national territory is composed of islands; continental countries are excluded. The snapshot is bundled locally, so gameplay makes no country-data network requests.

Common general-knowledge answer additions include everyday foods, animals, objects, sports, animated films, and landmarks. Each added trait retains a direct HTTPS source in its topic JSON (Britannica, Australian Museum, NOAA, U.S. Forest Service, official sports bodies, Disney/Pixar, or UNESCO). The records are bundled locally and add ordinary valid answers without network calls at play time.

Seven future rounds use adjusted five-trait sets to keep their validated winning-trio counts within the 12Ã¢â‚¬â€œ40 range after these additions. The current UTC day is unchanged.

## USDA FNDDS searchable food registry

The food bank also includes 5,432 distinct named records from the USDA FoodData Central [FNDDS 2021-2023 download](https://fdc.nal.usda.gov/download-datasets/) (released October 31, 2024). The records are public-domain USDA data and are shipped as a static JSON snapshot. The generator is `scripts/generate-fndds-food-bank.ps1`; it fetches the USDA ZIP only when regenerating the snapshot and does not run during gameplay. Each item retains its FDC ID, survey category, and direct USDA record URL. Broad category traits (such as beverage, grain, dairy, or vegetable) come from FNDDS category names; records outside conservative categories remain searchable with no traits. This is a survey-food registry, not a comprehensive culinary encyclopedia: entries can be U.S.-survey-oriented, classifications are category-level, and FNDDS does not supply population or player popularity. No rarity tier should be inferred from survey sample frequency.

Everyday food curation keeps FDC IDs stable while a reviewed local override file (`food-curation.json`) supplies concise canonical names and common spellings/plurals for selected raw or basic foods. The generator preserves the original USDA description as an alias when a canonical is shortened. It checks normalized names against the hand-curated `topics/foods.json` registry and drops accidental aliases that would point to multiple distinct IDs; an override that would replace a manual canonical/alias stops generation for review. Explicit shared aliases are retained only when labeled intentional in the override file, so “berries” remains ambiguous between Strawberry and Blueberry rather than silently choosing one. Thus “kiwi,” “kiwifruit,” and “kiwi fruit, raw” resolve to one FDC entity, while “orange,” “orange juice,” and “orange chicken” remain different foods. Plural rules are limited to explicitly curated records and exceptions are listed in the override file. Unknown and genuinely ambiguous inputs remain unchanged for player clarification.

The food pipeline is offline at play time and has no paid or live AI dependency. Future data additions can combine other openly licensed/public-domain food datasets only after recording each source's license, stable source identifier, trait evidence, and reviewed aliases; never infer traits from a fuzzy title match. Familiarity is not computed from USDA survey counts: absent a licensed, documented popularity proxy, future rarity remains question-relative editorial labeling, not a fabricated frequency statistic. The same integrity rules apply across the three games: canonical IDs identify answer entities, aliases are not extra answers, topic-specific resolution is exact/unique, and a collision stays ambiguous rather than silently choosing a record.

The January 9 Saturn Domino puzzle enumerates all 19 distinct complete four-stop paths supported by its existing node pool and sourced links. They are alternate traversals of the same verified graph, not new unsourced claims; the current Dec 25 route is unchanged.

The active general animal bank also includes nine additional entries drawn from the existing sourced wildlife file (platypus, echidna, koala, red kangaroo, emperor penguin, green sea turtle, western honey bee, giant panda, and humpback whale). Their specific claims retain the Australian Museum, National Geographic, British Antarctic Survey, NOAA, U.S. Fish and Wildlife Service, and USDA Forest Service source URLs. Broad traits are copied only where their source-backed fact directly supports the corresponding animal trait; overlapping broad aliases are excluded.

The 2026-12-26 animal round has additional distinct valid choices from those source-backed records; the regression verifies a five-trait route using Penguin, Frog, and Platypus. Some other animal prompts remain narrow and are called out by the coverage report.

The Dec 26 animal traits use bird, amphibian, aquatic, egg-laying, and flight-capable categories; the indexed bank yields 22 distinct winning trios after the wildlife expansion. The remaining category-candidate counts are visible in the validator report for review.

To keep the future animal prompts comparable after adding wildlife, the remaining upcoming five-trait sets were rebalanced using the coverage validator; the new valid-trio counts for those animal days are 12, 18, 21, and 36 (alongside Dec 26's 22). The Dec 25 live questions remain unchanged. Counts include combinations of distinct entities and preserve at least one neutral distractor.

The general sports bank now includes Rugby sevens, Skateboarding, Breaking, and Chess, reusing their already verified sport-form facts from World Rugby, Olympics.com (without its Olympic-history attributes in the active general bank), and FIDE. This grows that active topic from 13 to 17 names. These are valid searchable answers even in rounds where they match none of the selected traits.

The active general-sports answer bank now has 21 names, adding Rugby sevens, Skateboarding, Breaking, Chess, Lacrosse, Cricket, Ice hockey, and Rowing. Added facts use governing-body sources: World Rugby, Olympics.com sport pages, FIDE, World Lacrosse, ICC, IIHF, and World Rowing. Olympic appearance/debut facts are excluded from the general topic. Future sports prompts were rebalanced after the additions; their valid-trio counts remain within the validator's 12Ã¢â‚¬â€œ40 comparison band. Narrow equipment traits such as stick or board still have only three named candidates and are reported.

## Rarity estimate and scoring

Collector's per-trait estimate uses the number of unique verified answers in the active question bank for that trait: 20+ Common Ã—1, 10â€“19 Uncommon Ã—1.25, 5â€“9 Rare Ã—1.5, and fewer than five Deep Cut Ã—2. A single verified answer that covers at least four of the question's five traits is Special Ã—3. These are transparent game-option counts, not claimed popularity or player-frequency statistics. Each distinct matched trait is one base point, multiplied once by its strongest contributing answer tier; aliases and overlapping answers never duplicate a trait score.

The everyday-object topic now includes common and less-obvious answers: reading publications, writing tools, specialist clocks, electronic devices, wheeled transport, kitchenware, and instruments. Each added trait has a direct Britannica reference page. The answer bank contains 36 canonical object entities. The future Dec 27 round was rebalanced to tell-time, transport, wheels, electric, and music traits, producing 28 verified winning trios.

The active general sports topic adds Rugby union, Water polo, and Team handball from World Rugby, World Aquatics, and the International Handball Federation; its existing Golf entity now has consolidated source-backed facts. The topic contains 24 unique canonical entities and expands the candidate range for field, water, court, ball, and individual sport traits without adding Olympic-history trivia.

The other upcoming object prompts were also rebalanced against the 36-entity category bank: Dec 29, Jan 1, Jan 3, Jan 5, and Jan 8 now yield 32, 32, 28, 28, and 32 distinct valid trios respectively. Along with Dec 27's 28, these avoid the prior 525â€“781 trio spread while retaining five sourced traits and neutral answers.

## General-knowledge prompt coverage pass — 2026-12-26

Future Domino continent routes (Dec 27–Jan 8) were rebuilt only from existing and newly cited edges to familiar UNESCO landmarks, cities, and countries. The source-backed graph now has 94 nodes and 131 links; these 13 upcoming prompts have 4–5 distinct complete paths each (previously 1 each), and each of their first three stop positions has 3–5 distinct valid answers. The fixed Earth endpoint remains one by puzzle design. Existing Dec 25–26 route pools were not edited.

Future Footnote prompts (Dec 27–Jan 9) now each have at least two separately verified connections, with three HTTPS citations per connection. The new explanations describe independent facts (for example the properties of a sport, a landmark's history, or a river's actual destination); accepted wording variants are not counted as connections. The Dec 26 Paris question and its stored results remain unchanged.

The active general animated-film bank grew from 11 to 22 entities with sourced titles from Disney, Pixar, Studio Ghibli, and the Academy Awards. Future film prompts continue to have at least five answers for each required trait and at least 342 distinct valid three-answer combinations.

The animal bank grew from 20 to 35 entities, adding familiar domestic birds and mammals, amphibians, and insects with Britannica, Smithsonian, CDC, and other direct references. Future animal prompts now have 478–721 valid trios, at least 28 unique scoring entities, and at least four candidates for each required trait. The heritage bank grew from 10 to 21 entities using UNESCO World Heritage records (including Angkor, Himeji, Tikal, Teotihuacan, Lalibela, Great Zimbabwe, Kilwa, Alhambra, and Mont-Saint-Michel). Future heritage prompts have 288–429 distinct trios, at least 20 scoring entities, and no required trait with fewer than four options.

Future sports prompts were rebalanced to common ball, court, field, net, individual, and water-sport facts. Across those future prompts, each required trait has at least four candidate sports, each round has at least 20 qualifying entities, a neutral answer, and 90–144 valid distinct trios. The compact answer banks constrain how far these counts can grow without adding specifically verified discipline facts; obscure equipment labels were removed from upcoming clues instead of padded with aliases.
## Broad general-knowledge answer additions - 2026-12-26
- Added source-backed animal entities Goat, Sheep, Rabbit, Parrot, Crocodile, Octopus, Salmon, and Bullfrog; enriched the existing Domestic Duck with a cited flight fact. Duplicate aliases were not added as separate answers. Britannica species pages are cited per fact.
- Expanded everyday objects with laptop computer, headphones, speaker, smartwatch, mug, plate, chopsticks, motorcycle, airplane, and printer facts. Each added fact has a Britannica reference. The older `laptop` alias still resolves to the existing `Computer` entity, so the new answer canonical is `Laptop computer`.
- Expanded general sports with netball, softball, squash, padel, American football, fencing, gymnastics, canoe sprint, taekwondo, and archery using governing-body references.
- Expanded animated films with Inside Out, Up, Brave, Soul, Elemental, and Encanto using official Disney and Academy pages.
- The broad food bank was already populated from the USDA FNDDS open-data source and was not duplicated or padded in this pass. Prompt-relative unit checks test each scheduled animal/object/sports/film trait pool, qualifying choice count, neutral distractor, and exact spelling resolution.
