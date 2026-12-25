# Domino v1 source ledger

The MVP uses three UTC-rotating solar-system route puzzles. Every enabled adjacent link is listed in `puzzles.json` with a short relation and a NASA source. The accepted route set is deliberately small and fixed; cards with no curated source link are decoys.

| Source | Claims used |
| --- | --- |
| [NASA Inner Planets Diagram](https://science.nasa.gov/photojournal/inner-planets-diagram/) | Mercury, Venus, Earth, and Mars are the four terrestrial inner planets. |
| [NASA Chapter 1: The Solar System](https://science.nasa.gov/learn/basics-of-space-flight/chapter1-1/) | The Sun is the system's star; planets including Mercury and Earth orbit the Sun. |
| [NASA Mercury facts](https://science.nasa.gov/mercury/facts/), [Venus facts](https://science.nasa.gov/venus/venus-facts/), [Earth facts](https://science.nasa.gov/earth/facts/), [Mars facts](https://science.nasa.gov/mars/facts/), and [Jupiter facts](https://science.nasa.gov/jupiter/jupiter-facts/) | Individual orbital relations used by route links. |
| [NASA Moon facts](https://science.nasa.gov/moon/facts/) | The Moon is Earth's natural satellite. |
| [NASA Voyager 2](https://science.nasa.gov/mission/voyager/voyager-2/) | Voyager 2 flew past Jupiter; the spacecraft is included as an unlinked decoy for the sample route. |

Route validation checks all five consecutive links and the three required node categories. The one-point wildcard can cover exactly one missing category; it does not create an unsupported link.
