# Collector v2 source ledger

The v2 topic banks contain nine candidate answers each, including a sourced candidate that matches none of the traits in its scheduled question. Every answer fact links to a source beside its explanation. The validator checks that every fact names a secure source URL, each round has multiple winning answer trios, and each bank includes a nonmatching answer.

| Topic | Source set | Claims supported |
| --- | --- | --- |
| Geography | [European Union member countries](https://european-union.europa.eu/principles-countries-history/eu-countries_en), [countries using the euro](https://european-union.europa.eu/institutions-law-budget/euro/countries-using-euro_en), EU history pages, and Britannica country profiles | EU membership, euro usage, coastline or landlocked status, shared borders, Olympic host cities, and EU founding membership |
| Science | [NASA Solar System facts](https://science.nasa.gov/solar-system/solar-system-facts/), NASA planet pages, and NASA temperature reference | Planet classes, moons, rings, rotation, inner-planet status, and Venus being hottest |
| History | [UNESCO World Heritage List](https://whc.unesco.org/en/list/) records for the eight listed sites | World Heritage status, location, cultural period, and documented stone, ceremonial, and defensive features |
| Nature | Australian Museum, National Geographic, British Antarctic Survey, U.S. Fish and Wildlife Service, NOAA Fisheries, USDA Forest Service, and WWF species pages | Taxonomy, egg laying, habitat, migration, flightlessness, and pollination |
| Sports | International Olympic Committee sport pages, FIBA, IFAB, FIVB, World Rugby, ITF, and IOC Olympic programme material | Olympic programme status and debut dates, team or individual formats, balls, courts, and board sports |
| Pop culture | [Pixar feature films](https://www.pixar.com/feature-films/), official Disney movie pages, and Academy Awards ceremony records | Studio, release period, musical or ocean-story classification, and award results |
| Additional neutral entries | Britannica's [Kenya profile](https://www.britannica.com/place/Kenya), NASA's [Halley's Comet facts](https://science.nasa.gov/solar-system/comets/1p-halley/), [Ise Grand Shrine](https://www.isejingu.or.jp/en/), [WWF giant panda facts](https://www.worldwildlife.org/species/giant-panda), [FIDE chess](https://www.fide.com/), and Warner Bros.' [Dune](https://www.warnerbros.com/movies/dune) | Category membership plus one sourced fact for each added entity; neutral candidates provide no trait match in their scheduled round |

Review note: these records are curated for a casual local playtest. Some official sites block automated link checks; a human editorial pass should confirm source wording and each fact before a public launch. If a source or fact is corrected, update the topic file and rerun `npm run validate:puzzles`.
