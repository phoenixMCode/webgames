import geography from '../../../content/collector/v2/topics/world-geography.json';
import animals from '../../../content/collector/v2/topics/animals-general.json';
import objects from '../../../content/collector/v2/topics/everyday-objects.json';
import sports from '../../../content/collector/v2/topics/sports-general.json';
import films from '../../../content/collector/v2/topics/films.json';
import heritage from '../../../content/collector/v2/topics/heritage.json';

type BankAnswer = { id: string; canonical: string; aliases?: string[]; facts?: Record<string, { text: string; source: string }> };
type TopicData = { answers: BankAnswer[] };
export type ChainAnswer = BankAnswer & { category: string; categoryLabel: string; source: string; tier: 'common' | 'uncommon' | 'rare' | 'deep-cut' };
export type ChainCategory = 'city' | 'country' | 'animal' | 'object' | 'sport' | 'film' | 'heritage';
export type ChainPuzzle = { id: string; title: string; categories: [ChainCategory, ChainCategory, ChainCategory]; startAnchor: string; fallbacks: [string, string, string] };

const sourceByTopic: Record<Exclude<ChainCategory, 'city'>, string> = {
  country: 'https://unstats.un.org/unsd/methodology/m49/overview/', animal: 'https://www.si.edu/spotlight/biodiversity',
  object: 'https://www.si.edu/spotlight/everyday-design', sport: 'https://olympics.com/en/sports/',
  film: 'https://www.loc.gov/programs/national-film-preservation-board/film-registry/', heritage: 'https://whc.unesco.org/en/list/',
};
const cities: ChainAnswer[] = [
  ['Riyadh','Q3692'], ['Riga','Q1773'], ['Rotterdam','Q34370'], ['Recife','Q48344'], ['Raleigh','Q41087'], ['Richmond','Q43421'], ['Rosario','Q52535'], ['Reno','Q49225'], ['Rennes','Q647'], ['Rawalpindi','Q93230'], ['Rovaniemi','Q103717'], ['Ruse','Q160173'], ['Ranchi','Q174461'], ['Rajkot','Q11854'], ['Regina','Q1214'], ['Reims','Q41876'],
  ['Rome','Q220'], ['Rabat','Q3551'], ['Rio de Janeiro','Q8678'],
].map(([canonical, qid], index) => ({ id: `city-${String(index + 1).padStart(2, '0')}`, canonical, aliases: [], category: 'city', categoryLabel: 'city', source: `https://www.wikidata.org/wiki/${qid}`, tier: index < 4 ? 'common' : index < 12 ? 'uncommon' : index < 17 ? 'rare' : 'deep-cut' }));

function bank(topic: TopicData, category: Exclude<ChainCategory, 'city'>, commonIds: string[], uncommonIds: string[], deepIds: string[], source = sourceByTopic[category]): ChainAnswer[] {
  return topic.answers.map((answer) => ({ ...answer, category, categoryLabel: category, source: Object.values(answer.facts ?? {}).find((fact) => fact.source.startsWith('https://'))?.source ?? source, tier: commonIds.includes(answer.id.toLowerCase()) ? 'common' : uncommonIds.includes(answer.id.toLowerCase()) ? 'uncommon' : deepIds.includes(answer.id.toLowerCase()) ? 'deep-cut' : 'rare' }));
}
const countryAnswers = bank(geography as unknown as TopicData, 'country', ['usa','can','mex','gbr','fra','ita','esp','deu','jpn','ind','aus','bra','jam','egy','alb','ecu'], ['btn','kna','vct','tls','com','dza','ago','atg','brn','cpv','lso','mdv','eth'], ['fsm','kir','mhl','plw','stp','slb','tuv','vut','gnq','and']);
const animalAnswers = bank(animals as unknown as TopicData, 'animal', ['dog','cat','horse','elephant','whale','penguin','animal-domestic-cow','animal-domestic-pig','dolphin','frog'], ['wildlife-koala','wildlife-giant-panda','wildlife-mallard','toad','salamander','mosquito','ladybug'], ['wildlife-echidna','wildlife-platypus','wildlife-axolotl','wildlife-honey-bee'], 'https://www.si.edu/spotlight/biodiversity');
const objectAnswers = bank(objects as unknown as TopicData, 'object', ['book','pencil','clock','watch','bicycle','car','phone','computer','spoon','cup'], ['keyboard','radio','television','timer','lamp','fork'], ['typewriter','sundial','hourglass','grandfather-clock','cuckoo-clock','stopwatch','digital-camera'], 'https://www.si.edu/spotlight/everyday-design');
const sportAnswers = bank(sports as unknown as TopicData, 'sport', ['basketball','football','tennis','baseball','swimming','golf','running','general-cricket','general-ice-hockey'], ['volleyball','badminton','surfing','bowling','rowing','rugby-union'], ['general-rugby-sevens','general-breaking','general-lacrosse','water-polo','team-handball'], sourceByTopic.sport);
const filmAnswers = bank(films as unknown as TopicData, 'film', ['toy-story','frozen','lion-king','finding-nemo','moana','coco','cars','aladdin'], ['incredibles','beauty-beast','cinderella','mulan','zootopia'], ['ponyo','luca','wall-e','ratatouille','tangled'], sourceByTopic.film);
const heritageAnswers = bank(heritage as unknown as TopicData, 'heritage', ['giza','colosseum','great-wall','machu-picchu','stonehenge','taj-mahal'], ['alhambra','petra','acropolis','chichen-itza'], ['kilwa-kisiwani','great-zimbabwe','rapa-nui','lalibela','tikal','teotihuacan'], sourceByTopic.heritage);
export const chainAnswers: Record<ChainCategory, ChainAnswer[]> = { city: cities, country: countryAnswers, animal: animalAnswers, object: objectAnswers, sport: sportAnswers, film: filmAnswers, heritage: heritageAnswers };

export function chainLetter(value: string): string {
  const letters = value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleUpperCase().match(/[A-Z]/g);
  return letters?.at(-1) ?? '';
}
export function chainStarts(value: string): string {
  const letters = value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleUpperCase().match(/[A-Z]/g);
  return letters?.[0] ?? '';
}
export function chainPool(category: ChainCategory, requiredLetter: string, nextCategory?: ChainCategory, used: string[] = [], afterNextCategory?: ChainCategory): ChainAnswer[] {
  return chainAnswers[category].filter((answer) => {
    if (used.includes(answer.id) || chainStarts(answer.canonical) !== requiredLetter) return false;
    if (!nextCategory) return true;
    const nextLetter = chainLetter(answer.canonical);
    return chainAnswers[nextCategory].some((next) => chainStarts(next.canonical) === nextLetter && !used.includes(next.id) && (!afterNextCategory || chainAnswers[afterNextCategory].some((last) => chainStarts(last.canonical) === chainLetter(next.canonical) && !used.includes(last.id))));
  });
}

export function chainResolve(input: string, category: ChainCategory, requiredLetter: string, nextCategory?: ChainCategory, used: string[] = [], afterNextCategory?: ChainCategory): { answer?: ChainAnswer; ambiguous: boolean } {
  const normalize = (value: string) => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase().replace(/[^\p{Letter}\p{Number}]+/gu, ' ').trim().replace(/\s+/g, ' ');
  const candidate = normalize(input);
  if (!candidate) return { ambiguous: false };
  const matches = chainPool(category, requiredLetter, nextCategory, used, afterNextCategory).filter((answer) => [answer.canonical, ...(answer.aliases ?? [])].some((value) => normalize(value) === candidate));
  return matches.length === 1 ? { answer: matches[0], ambiguous: false } : { ambiguous: matches.length > 1 };
}

export type ChainCoverage = { categories: [ChainCategory, ChainCategory, ChainCategory]; firstChoices: number; minSecondChoices: number; maxSecondChoices: number; minThirdChoices: number; maxThirdChoices: number; completePaths: number };
export function chainCoverageForDate(date: string): ChainCoverage {
  const puzzle = chainPuzzleForDate(date);
  const first = chainPool(puzzle.categories[0], chainLetter(puzzle.startAnchor), puzzle.categories[1], [], puzzle.categories[2]);
  const secondCounts: number[] = [];
  const thirdCounts: number[] = [];
  let paths = 0;
  for (const firstAnswer of first) {
    const second = chainPool(puzzle.categories[1], chainLetter(firstAnswer.canonical), puzzle.categories[2], [firstAnswer.id]);
    secondCounts.push(second.length);
    for (const secondAnswer of second) {
      const third = chainPool(puzzle.categories[2], chainLetter(secondAnswer.canonical), undefined, [firstAnswer.id, secondAnswer.id]);
      thirdCounts.push(third.length);
      paths += third.length;
    }
  }
  const min = (values: number[]) => values.length ? Math.min(...values) : 0;
  const max = (values: number[]) => values.length ? Math.max(...values) : 0;
  return { categories: puzzle.categories, firstChoices: first.length, minSecondChoices: min(secondCounts), maxSecondChoices: max(secondCounts), minThirdChoices: min(thirdCounts), maxThirdChoices: max(thirdCounts), completePaths: paths };
}

export function chainAlternativeRoutes(puzzle: ChainPuzzle, excludedIds: string[] = [], limit = 3): ChainAnswer[][] {
  const excluded = new Set(excludedIds);
  const routes: ChainAnswer[][] = [];
  const first = chainPool(puzzle.categories[0], chainLetter(puzzle.startAnchor), puzzle.categories[1], [], puzzle.categories[2]);
  for (const firstAnswer of first) {
    if (excluded.has(firstAnswer.id)) continue;
    const second = chainPool(puzzle.categories[1], chainLetter(firstAnswer.canonical), puzzle.categories[2], [firstAnswer.id]);
    for (const secondAnswer of second) {
      if (excluded.has(secondAnswer.id)) continue;
      const third = chainPool(puzzle.categories[2], chainLetter(secondAnswer.canonical), undefined, [firstAnswer.id, secondAnswer.id]);
      const lastAnswer = third.find((answer) => !excluded.has(answer.id));
      if (!lastAnswer) continue;
      routes.push([firstAnswer, secondAnswer, lastAnswer]);
      if (routes.length >= limit) return routes;
    }
  }
  return routes;
}

export function chainPuzzleForDate(date: string): ChainPuzzle {
  const day = Math.floor((Date.parse(`${date}T00:00:00Z`) - Date.parse('2026-12-25T00:00:00Z')) / 86_400_000);
  const patterns: [ChainCategory, ChainCategory, ChainCategory][] = [
    ['city','country','country'], ['country','animal','object'], ['country','country','animal'], ['country','object','animal'], ['city','country','animal'], ['country','animal','film'],
  ];
  const preferred = ((day % patterns.length) + patterns.length) % patterns.length;
  const anchors = [...chainAnswers.city, ...chainAnswers.country, ...chainAnswers.animal, ...chainAnswers.object, ...chainAnswers.sport, ...chainAnswers.film, ...chainAnswers.heritage];
  let selected = patterns[preferred];
  let startAnchor = '';
  for (let offset = 0; offset < patterns.length && !startAnchor; offset += 1) {
    const candidateCategories = patterns[(preferred + offset) % patterns.length];
    const availableAnchors = anchors.filter((anchor) => chainPool(candidateCategories[0], chainLetter(anchor.canonical), candidateCategories[1], [], candidateCategories[2]).length >= 5);
    if (availableAnchors.length) { selected = candidateCategories; startAnchor = availableAnchors[(day % availableAnchors.length + availableAnchors.length) % availableAnchors.length].canonical; }
  }
  // Retain Eiffel Tower -> R -> city as the clear opening example whenever that pattern is selected.
  if (preferred === 0 && chainPool('city', 'R', 'country', [], 'country').length >= 5) { selected = patterns[0]; startAnchor = 'Eiffel Tower'; }
  return { id: `chain-${date}`, title: ['The Letter Trail','Around the World','Wildlife Chain','Everyday Links','City to Nature','Screen to Street'][preferred], categories: selected, startAnchor: startAnchor || 'Eiffel Tower', fallbacks: ['', '', ''] };
}
