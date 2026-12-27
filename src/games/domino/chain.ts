import geography from '../../../content/collector/v2/topics/world-geography.json';
import animals from '../../../content/collector/v2/topics/animals-general.json';
import objects from '../../../content/collector/v2/topics/everyday-objects.json';
import sports from '../../../content/collector/v2/topics/sports-general.json';
import films from '../../../content/collector/v2/topics/films.json';
import heritage from '../../../content/collector/v2/topics/heritage.json';
import geonamesCities from '../../../content/domino/v2/geonames-cities.json';

type BankAnswer = { id: string; canonical: string; aliases?: string[]; facts?: Record<string, { text: string; source: string }> };
type TopicData = { answers: BankAnswer[] };
type GeoNamesTierCode = 0 | 1 | 2 | 3;
export type ChainAnswer = BankAnswer & { category: string; categoryLabel: string; source: string; tier: 'common' | 'uncommon' | 'rare' | 'deep-cut' };
export type ChainCategory = 'city' | 'country' | 'animal' | 'object' | 'sport' | 'film' | 'heritage';
export type ChainPuzzle = { id: string; title: string; categories: [ChainCategory, ChainCategory, ChainCategory]; startAnchor: string; fallbacks: [string, string, string]; bankVersion: 'legacy' | 'geonames-v1' };

const sourceByTopic: Record<Exclude<ChainCategory, 'city'>, string> = {
  country: 'https://unstats.un.org/unsd/methodology/m49/overview/', animal: 'https://www.si.edu/spotlight/biodiversity',
  object: 'https://www.si.edu/spotlight/everyday-design', sport: 'https://olympics.com/en/sports/',
  film: 'https://www.loc.gov/programs/national-film-preservation-board/film-registry/', heritage: 'https://whc.unesco.org/en/list/',
};
const geoCityRows = Object.values(geonamesCities as unknown as Record<string, Array<[string, string, string, GeoNamesTierCode]>>).flat().map(([id, ascii, name, tierCode]) => ({ id, ascii, name: name || ascii, tierCode }));
const priorGeoTierCodeByName = new Map(geoCityRows.map((city) => [city.ascii.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase(), city.tierCode]));
const tierByCode: Record<GeoNamesTierCode, ChainAnswer['tier']> = { 0: 'common', 1: 'uncommon', 2: 'rare', 3: 'deep-cut' };
const baseCities: ChainAnswer[] = [
  ['Riyadh','Q3692'], ['Riga','Q1773'], ['Rotterdam','Q34370'], ['Recife','Q48344'], ['Raleigh','Q41087'], ['Richmond','Q43421'], ['Rosario','Q52535'], ['Reno','Q49225'], ['Rennes','Q647'], ['Rawalpindi','Q93230'], ['Rovaniemi','Q103717'], ['Ruse','Q160173'], ['Ranchi','Q174461'], ['Rajkot','Q11854'], ['Regina','Q1214'], ['Reims','Q41876'],
  ['Rome','Q220'], ['Rabat','Q3551'], ['Rio de Janeiro','Q8678'],
].map(([canonical, qid], index) => ({ id: `city-${String(index + 1).padStart(2, '0')}`, canonical, aliases: [], category: 'city', categoryLabel: 'city', source: `https://www.wikidata.org/wiki/${qid}`, tier: index < 4 ? 'common' as const : index < 12 ? 'uncommon' as const : index < 17 ? 'rare' as const : 'deep-cut' as const }));
const additionalCities: ChainAnswer[] = ([
  ['London','Q84',['London, UK','London, England','London, United Kingdom']], ['Paris','Q90',['Paris, France']], ['Tokyo','Q1490',[]], ['New York City','Q60',['New York']], ['Cairo','Q85',[]], ['Delhi','Q1353',['New Delhi']],
  ['Mumbai','Q1156',['Bombay']], ['Singapore','Q334',[]], ['Seoul','Q8684',[]], ['Sydney','Q3130',[]], ['Mexico City','Q1489',['Ciudad de Mexico']],
  ['Lima','Q2868',[]], ['Buenos Aires','Q1486',[]], ['Toronto','Q172',[]], ['Cape Town','Q5465',[]], ['Manila','Q1461',[]], ['Bogota','Q2841',['Bogotá']],
 ] as Array<[string, string, string[]]>).map(([canonical, qid, aliases], index) => ({ id: `city-${String(index + baseCities.length + 1).padStart(2, '0')}`, canonical, aliases, category: 'city', categoryLabel: 'city', source: `https://www.wikidata.org/wiki/${qid}`, tier: index < 5 ? 'common' as const : index < 11 ? 'uncommon' as const : index < 15 ? 'rare' as const : 'deep-cut' as const }));
const legacyCities: ChainAnswer[] = [...baseCities, ...additionalCities];
const legacyCityNames = new Set(legacyCities.map((city) => city.canonical.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()));
const geoCities: ChainAnswer[] = geoCityRows.filter((city) => !legacyCityNames.has(city.ascii.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase())).map((city) => ({
  id: `city-geonames-${city.id}`, canonical: city.ascii || city.name,
  aliases: city.name && city.name !== city.ascii ? [city.name] : [], category: 'city', categoryLabel: 'city',
  source: `https://www.geonames.org/${city.id}/`, tier: tierByCode[city.tierCode],
}));
const recognizableLegacyCities = new Set([
  'riyadh','riga','rotterdam','recife','rome','rabat','rio de janeiro','london','paris','tokyo','new york city','cairo','delhi','mumbai',
  'singapore','seoul','sydney','mexico city','lima','buenos aires','toronto','cape town','manila','bogota','oslo',
]);
const curatedLegacyCities: ChainAnswer[] = legacyCities.map((city) => ({
    ...city,
    // Familiar, source-identified legacy city entities use the Common editorial tier.
    // GeoNames size bands apply to the rest; they are not answer-frequency data.
    tier: recognizableLegacyCities.has(city.canonical.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()) ? 'common' as const : city.tier,
  }));
const cities: ChainAnswer[] = [...curatedLegacyCities, ...geoCities];

function bank(topic: TopicData, category: Exclude<ChainCategory, 'city'>, commonIds: string[], uncommonIds: string[], deepIds: string[], source = sourceByTopic[category]): ChainAnswer[] {
  // Unclassified entities get a neutral Uncommon estimate. Rare is reserved for
  // deliberately reviewed IDs; absence from an editorial list is not evidence of rarity.
  return topic.answers.map((answer) => ({ ...answer, category, categoryLabel: category, source: Object.values(answer.facts ?? {}).find((fact) => fact.source.startsWith('https://'))?.source ?? source, tier: commonIds.includes(answer.id.toLowerCase()) ? 'common' : uncommonIds.includes(answer.id.toLowerCase()) ? 'uncommon' : deepIds.includes(answer.id.toLowerCase()) ? 'deep-cut' : 'uncommon' }));
}
const countryAnswers = bank(geography as unknown as TopicData, 'country', ['usa','can','mex','gbr','fra','ita','esp','deu','jpn','ind','aus','bra','jam','egy','alb','ecu'], ['btn','kna','vct','tls','com','dza','ago','atg','brn','cpv','lso','mdv','eth'], ['fsm','kir','mhl','plw','stp','slb','tuv','vut','gnq','and']);
const animalAnswers = bank(animals as unknown as TopicData, 'animal', ['dog','cat','horse','elephant','whale','penguin','animal-domestic-cow','animal-domestic-pig','dolphin','frog'], ['wildlife-koala','wildlife-giant-panda','wildlife-mallard','toad','salamander','mosquito','ladybug'], ['wildlife-echidna','wildlife-platypus','wildlife-axolotl','wildlife-honey-bee'], 'https://www.si.edu/spotlight/biodiversity');
const objectAnswers = bank(objects as unknown as TopicData, 'object', ['book','pencil','clock','watch','bicycle','car','phone','computer','spoon','cup','jukebox','electric-scooter'], ['keyboard','radio','television','timer','lamp','fork'], ['typewriter','sundial','hourglass','grandfather-clock','cuckoo-clock','stopwatch','digital-camera'], 'https://www.si.edu/spotlight/everyday-design');
const sportAnswers = bank(sports as unknown as TopicData, 'sport', ['basketball','football','tennis','baseball','swimming','golf','running','general-cricket','general-ice-hockey'], ['volleyball','badminton','surfing','bowling','rowing','rugby-union'], ['general-rugby-sevens','general-breaking','general-lacrosse','water-polo','team-handball'], sourceByTopic.sport);
const filmAnswers = bank(films as unknown as TopicData, 'film', ['toy-story','frozen','lion-king','finding-nemo','moana','coco','cars','aladdin'], ['incredibles','beauty-beast','cinderella','mulan','zootopia'], ['ponyo','luca','wall-e','ratatouille','tangled'], sourceByTopic.film);
const heritageAnswers = bank(heritage as unknown as TopicData, 'heritage', ['giza','colosseum','great-wall','machu-picchu','stonehenge','taj-mahal'], ['alhambra','petra','acropolis','chichen-itza'], ['kilwa-kisiwani','great-zimbabwe','rapa-nui','lalibela','tikal','teotihuacan'], sourceByTopic.heritage);
export const chainAnswers: Record<ChainCategory, ChainAnswer[]> = { city: cities, country: countryAnswers, animal: animalAnswers, object: objectAnswers, sport: sportAnswers, film: filmAnswers, heritage: heritageAnswers };
const legacyAnimals = animals.answers.filter((answer) => !['goat','sheep','rabbit','parrot','crocodile','octopus','salmon','bullfrog'].includes(answer.id)).map((answer) => answer.id === 'animal-domestic-duck' && answer.facts ? { ...answer, facts: Object.fromEntries(Object.entries(answer.facts).filter(([trait]) => trait !== 'can-fly')) } : answer);
const legacyAnimalAnswers = bank({ answers: legacyAnimals } as unknown as TopicData, 'animal', ['dog','cat','horse','elephant','whale','penguin','animal-domestic-cow','animal-domestic-pig','dolphin','frog'], ['wildlife-koala','wildlife-giant-panda','wildlife-mallard','toad','salamander','mosquito','ladybug'], ['wildlife-echidna','wildlife-platypus','wildlife-axolotl','wildlife-honey-bee'], 'https://www.si.edu/spotlight/biodiversity');
const legacyObjectAnswers = bank({ answers: objects.answers.filter((answer) => !['laptop','headphones','speaker','smartwatch','mug','plate','chopsticks','motorcycle','airplane','printer'].includes(answer.id)) } as unknown as TopicData, 'object', ['book','pencil','clock','watch','bicycle','car','phone','computer','spoon','cup'], ['keyboard','radio','television','timer','lamp','fork'], ['typewriter','sundial','hourglass','grandfather-clock','cuckoo-clock','stopwatch','digital-camera'], 'https://www.si.edu/spotlight/everyday-design');
const legacySportAnswers = bank({ answers: sports.answers.filter((answer) => !['netball','softball','squash','padel','american-football','fencing','gymnastics','canoe-sprint','taekwondo','archery'].includes(answer.id)) } as unknown as TopicData, 'sport', ['basketball','football','tennis','baseball','swimming','golf','running','general-cricket','general-ice-hockey'], ['volleyball','badminton','surfing','bowling','rowing','rugby-union'], ['general-rugby-sevens','general-breaking','general-lacrosse','water-polo','team-handball'], sourceByTopic.sport);
const legacyFilmAnswers = bank({ answers: films.answers.filter((answer) => !['inside-out','brave','soul','elemental','encanto'].includes(answer.id)) } as unknown as TopicData, 'film', ['toy-story','frozen','lion-king','finding-nemo','moana','coco','cars','aladdin'], ['incredibles','beauty-beast','cinderella','mulan','zootopia'], ['ponyo','luca','wall-e','ratatouille','tangled'], sourceByTopic.film);
const legacyChainAnswers: Record<ChainCategory, ChainAnswer[]> = { city: curatedLegacyCities, country: countryAnswers, animal: legacyAnimalAnswers, object: legacyObjectAnswers, sport: legacySportAnswers, film: legacyFilmAnswers, heritage: heritageAnswers };

function indexAnswers(answersByCategory: Record<ChainCategory, ChainAnswer[]>) {
  return Object.fromEntries(Object.entries(answersByCategory).map(([category, answers]) => {
  const byLetter = new Map<string, ChainAnswer[]>();
  for (const answer of answers) {
    const letter = chainStarts(answer.canonical);
    const current = byLetter.get(letter);
    if (current) current.push(answer); else byLetter.set(letter, [answer]);
  }
  return [category, byLetter];
  })) as Record<ChainCategory, Map<string, ChainAnswer[]>>;
}
const answersByStartingLetter = indexAnswers(chainAnswers);
const legacyAnswersByStartingLetter = indexAnswers(legacyChainAnswers);
const qualifiedIndexCache = new Map<string, Record<ChainCategory, Map<string, ChainAnswer[]>>>();
const qualifiedIdsCache = new Map<string, Record<ChainCategory, Set<string>>>();
const answersById: Record<ChainPuzzle['bankVersion'], Record<ChainCategory, Map<string, ChainAnswer>>> = {
  'geonames-v1': Object.fromEntries(Object.entries(chainAnswers).map(([category, answers]) => [category, new Map(answers.map((answer) => [answer.id, answer]))])) as Record<ChainCategory, Map<string, ChainAnswer>>,
  legacy: Object.fromEntries(Object.entries(legacyChainAnswers).map(([category, answers]) => [category, new Map(answers.map((answer) => [answer.id, answer]))])) as Record<ChainCategory, Map<string, ChainAnswer>>,
};

export function chainLetter(value: string): string {
  const letters = value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleUpperCase().match(/[A-Z]/g);
  return letters?.at(-1) ?? '';
}

function editDistanceAtMostOne(left: string, right: string): boolean {
  if (Math.abs(left.length - right.length) > 1) return false;
  if (left.length === right.length) {
    let differences = 0;
    for (let index = 0; index < left.length; index += 1) if (left[index] !== right[index] && ++differences > 1) return false;
    return true;
  }
  const shorter = left.length < right.length ? left : right;
  const longer = left.length < right.length ? right : left;
  let i = 0; let j = 0; let skipped = false;
  while (i < shorter.length && j < longer.length) {
    if (shorter[i] === longer[j]) { i += 1; j += 1; }
    else if (skipped) return false;
    else { skipped = true; j += 1; }
  }
  return true;
}
export function chainStarts(value: string): string {
  const letters = value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleUpperCase().match(/[A-Z]/g);
  return letters?.[0] ?? '';
}
function qualifiedNextIndex(afterNextCategory: ChainCategory, minAfterNextChoices: number, bankVersion: ChainPuzzle['bankVersion']): Record<ChainCategory, Map<string, ChainAnswer[]>> {
  const key = `${bankVersion}:${afterNextCategory}:${minAfterNextChoices}`;
  const cached = qualifiedIndexCache.get(key);
  if (cached) return cached;
  const answers = bankVersion === 'legacy' ? legacyChainAnswers : chainAnswers;
  const afterIndex = bankVersion === 'legacy' ? legacyAnswersByStartingLetter : answersByStartingLetter;
  const index = indexAnswers(Object.fromEntries(Object.entries(answers).map(([category, categoryAnswers]) => [category, categoryAnswers.filter((answer) => (afterIndex[afterNextCategory].get(chainLetter(answer.canonical)) ?? []).length >= minAfterNextChoices)])) as Record<ChainCategory, ChainAnswer[]>);
  qualifiedIndexCache.set(key, index);
  qualifiedIdsCache.set(key, Object.fromEntries(Object.entries(index).map(([category, letters]) => [category, new Set([...letters.values()].flat().map((answer) => answer.id))])) as Record<ChainCategory, Set<string>>);
  return index;
}

const chainPoolCache = new Map<string, ChainAnswer[]>();
export function chainPool(category: ChainCategory, requiredLetter: string, nextCategory?: ChainCategory, used: string[] = [], afterNextCategory?: ChainCategory, minNextChoices = 1, minAfterNextChoices = 1, bankVersion: ChainPuzzle['bankVersion'] = 'geonames-v1'): ChainAnswer[] {
  const cacheKey = `${bankVersion}:${category}:${requiredLetter}:${nextCategory ?? ''}:${afterNextCategory ?? ''}:${minNextChoices}:${minAfterNextChoices}:${used.join(',')}`;
  const cached = chainPoolCache.get(cacheKey);
  if (cached) return cached;
  const sourceIndex = bankVersion === 'legacy' ? legacyAnswersByStartingLetter : answersByStartingLetter;
  const viableNextIndex = afterNextCategory ? qualifiedNextIndex(afterNextCategory, minAfterNextChoices, bankVersion) : sourceIndex;
  const pool = (sourceIndex[category].get(requiredLetter) ?? []).filter((answer) => {
    if (used.includes(answer.id) || chainStarts(answer.canonical) !== requiredLetter) return false;
    if (!nextCategory) return true;
    const nextLetter = chainLetter(answer.canonical);
    const next = viableNextIndex[nextCategory].get(nextLetter) ?? [];
    if (next.length < minNextChoices) return false;
    const idLookup = answersById[bankVersion][nextCategory];
    const qualifiedIds = afterNextCategory ? qualifiedIdsCache.get(`${bankVersion}:${afterNextCategory}:${minAfterNextChoices}`)?.[nextCategory] : undefined;
    const excludedNext = used.reduce((count, id) => {
      const candidate = idLookup.get(id);
      return count + (candidate && chainStarts(candidate.canonical) === nextLetter && (!qualifiedIds || qualifiedIds.has(candidate.id)) ? 1 : 0);
    }, 0);
    return next.length - excludedNext >= minNextChoices;
  });
  chainPoolCache.set(cacheKey, pool);
  return pool;
}

export function chainResolve(input: string, category: ChainCategory, requiredLetter: string, nextCategory?: ChainCategory, used: string[] = [], afterNextCategory?: ChainCategory, minNextChoices = 1, minAfterNextChoices = 1, bankVersion: ChainPuzzle['bankVersion'] = 'geonames-v1'): { answer?: ChainAnswer; ambiguous: boolean } {
  const normalize = (value: string) => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase().replace(/[^\p{Letter}\p{Number}]+/gu, ' ').trim().replace(/\s+/g, ' ');
  const candidate = normalize(input);
  if (!candidate) return { ambiguous: false };
  const pool = chainPool(category, requiredLetter, nextCategory, used, afterNextCategory, minNextChoices, minAfterNextChoices, bankVersion);
  const names = (answer: ChainAnswer) => [answer.canonical, ...(answer.aliases ?? [])].map(normalize);
  const exact = pool.filter((answer) => names(answer).includes(candidate));
  if (exact.length) return exact.length === 1 ? { answer: exact[0], ambiguous: false } : { ambiguous: true };
  if (candidate.length < 4) return { ambiguous: false };
  const fuzzy = pool.filter((answer) => names(answer).some((name) => name.length >= 4 && editDistanceAtMostOne(name, candidate)));
  return fuzzy.length === 1 ? { answer: fuzzy[0], ambiguous: false } : { ambiguous: fuzzy.length > 1 };
}

export type ChainCoverage = { categories: [ChainCategory, ChainCategory, ChainCategory]; firstChoices: number; secondChoicesFloor: number; thirdChoicesFloor: number; completePathLowerBound: number };
export function chainCoverageForDate(date: string): ChainCoverage {
  const puzzle = chainPuzzleForDate(date);
  const minTarget = puzzle.bankVersion === 'geonames-v1' ? 5 : 1;
  const first = chainPool(puzzle.categories[0], chainLetter(puzzle.startAnchor), puzzle.categories[1], [], puzzle.categories[2], minTarget, minTarget, puzzle.bankVersion);
  return { categories: puzzle.categories, firstChoices: first.length, secondChoicesFloor: first.length ? minTarget : 0, thirdChoicesFloor: first.length ? minTarget : 0, completePathLowerBound: first.length * minTarget * minTarget };
}

export function chainAlternativeRoutes(puzzle: ChainPuzzle, excludedIds: string[] = [], limit = 3): ChainAnswer[][] {
  const excluded = new Set(excludedIds);
  const routes: ChainAnswer[][] = [];
  const minimum = puzzle.bankVersion === 'geonames-v1' ? 5 : 1;
  const first = chainPool(puzzle.categories[0], chainLetter(puzzle.startAnchor), puzzle.categories[1], [], puzzle.categories[2], minimum, minimum, puzzle.bankVersion);
  for (const firstAnswer of first) {
    if (excluded.has(firstAnswer.id)) continue;
    const second = chainPool(puzzle.categories[1], chainLetter(firstAnswer.canonical), puzzle.categories[2], [firstAnswer.id], undefined, minimum, 1, puzzle.bankVersion);
    for (const secondAnswer of second) {
      if (excluded.has(secondAnswer.id)) continue;
      const third = chainPool(puzzle.categories[2], chainLetter(secondAnswer.canonical), undefined, [firstAnswer.id, secondAnswer.id], undefined, 1, 1, puzzle.bankVersion);
      const lastAnswer = third.find((answer) => !excluded.has(answer.id));
      if (!lastAnswer) continue;
      routes.push([firstAnswer, secondAnswer, lastAnswer]);
      if (routes.length >= limit) return routes;
    }
  }
  return routes;
}

const puzzleCache = new Map<string, ChainPuzzle>();
export function chainPuzzleForDate(date: string): ChainPuzzle {
  const cached = puzzleCache.get(date);
  if (cached) return cached;
  const day = Math.floor((Date.parse(`${date}T00:00:00Z`) - Date.parse('2026-12-25T00:00:00Z')) / 86_400_000);
  const patterns: [ChainCategory, ChainCategory, ChainCategory][] = [
    ['city','city','city'], ['country','city','city'], ['animal','city','city'], ['object','city','city'], ['sport','city','city'], ['film','city','city'], ['heritage','city','city'], ['city','country','city'], ['country','country','city'],
    ['city','animal','city'], ['city','object','city'], ['city','sport','city'], ['city','film','city'], ['city','heritage','city'],
  ];
  const preferred = ((day % patterns.length) + patterns.length) % patterns.length;
  const familiarAnchorNames = new Set(['Riyadh','Rome','Rabat','Rio de Janeiro','London','Paris','Tokyo','New York City','Cairo','Delhi','Mumbai','Singapore','Seoul','Sydney','Mexico City','Lima','Buenos Aires','Toronto','Cape Town','Manila','Bogota']);
  // Freeze the existing anchor pool against this answer-tier correction so future daily routes stay put.
  // GeoNames size tiers here are only an input to the pre-existing route schedule, not answer scoring.
  const stableAnchorNames = new Set(legacyCities.filter((city) => (priorGeoTierCodeByName.get(city.canonical.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()) ?? 3) === 0).map((city) => city.canonical));
  const anchors = Object.values(chainAnswers).flat().filter((answer) => familiarAnchorNames.has(answer.canonical) && stableAnchorNames.has(answer.canonical));
  // Keep the current and historical prompt definitions stable for saved daily runs.
  if (day <= 1) {
      let selected = patterns[preferred];
    let startAnchor = '';
    for (let offset = 0; offset < patterns.length && !startAnchor; offset += 1) {
      const candidateCategories = patterns[(preferred + offset) % patterns.length];
      const availableAnchors = anchors.filter((anchor) => chainPool(candidateCategories[0], chainLetter(anchor.canonical), candidateCategories[1], [], candidateCategories[2], 1, 1, 'legacy').length >= 5);
      if (availableAnchors.length) { selected = candidateCategories; startAnchor = availableAnchors[(day % availableAnchors.length + availableAnchors.length) % availableAnchors.length].canonical; }
    }
    if (preferred === 0 && chainPool('city', 'R', 'country', [], 'country', 1, 1, 'legacy').length >= 5) { selected = ['city','country','country']; startAnchor = 'Eiffel Tower'; }
    if (day === 1) { selected = ['country','animal','object']; startAnchor = 'Rotterdam'; }
    const puzzle: ChainPuzzle = { id: `chain-${date}`, title: ['The Letter Trail','Around the World','Wildlife Chain','Everyday Links','City to Nature','Screen to Street'][preferred % 6], categories: selected, startAnchor: startAnchor || 'Eiffel Tower', fallbacks: ['', '', ''], bankVersion: 'legacy' };
    puzzleCache.set(date, puzzle);
    return puzzle;
  }
  const futurePatterns = patterns;
  const letters = [...new Set(anchors.map((anchor) => chainLetter(anchor.canonical)).filter(Boolean))];
  const coverage = (categories: [ChainCategory, ChainCategory, ChainCategory], required: string) => {
    const first = chainPool(categories[0], required, categories[1], [], categories[2], 5, 5, 'geonames-v1');
    // chainPool enforces both downstream floors for every returned answer.
    // This lower bound ranks options without enumerating a potentially huge Cartesian route space.
    return { first: first.length, minSecond: first.length ? 5 : 0, minThird: first.length ? 5 : 0, completePathLowerBound: first.length * 25 };
  };
  const previousDate = new Date(Date.parse(`${date}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
  const previousAnchor = day > 1 ? chainPuzzleForDate(previousDate).startAnchor : '';
  let selected: [ChainCategory, ChainCategory, ChainCategory] | undefined;
  let startAnchor = '';
  // Rotate over eligible patterns first, then their eligible final letters and
  // familiar anchors. Never rank by raw city count: 5+20 valid paths is enough.
  for (const firstChoiceFloor of [20, 5]) {
    const eligiblePatterns = futurePatterns.flatMap((categories, patternIndex) => {
      const candidates = letters
        .map((letter) => ({ letter, first: coverage(categories, letter).first }))
        .filter((choice) => choice.first >= firstChoiceFloor)
        .sort((a, b) => a.letter.localeCompare(b.letter));
      return candidates.length ? [{ categories, patternIndex, candidates }] : [];
    });
    if (!eligiblePatterns.length) continue;
    const patternChoiceIndex = ((day - 2) % eligiblePatterns.length + eligiblePatterns.length) % eligiblePatterns.length;
    const patternChoice = eligiblePatterns[patternChoiceIndex];
    const letterStart = (day * 3 + patternChoice.patternIndex) % patternChoice.candidates.length;
    for (let letterOffset = 0; letterOffset < patternChoice.candidates.length && !startAnchor; letterOffset += 1) {
      const { letter: requiredLetter } = patternChoice.candidates[(letterStart + letterOffset) % patternChoice.candidates.length];
      const sameLetterAnchors = anchors.filter((anchor) => chainLetter(anchor.canonical) === requiredLetter);
      const anchorStart = (day * 7 + patternChoice.patternIndex) % sameLetterAnchors.length;
      for (let anchorOffset = 0; anchorOffset < sameLetterAnchors.length; anchorOffset += 1) {
        const candidateAnchor = sameLetterAnchors[(anchorStart + anchorOffset) % sameLetterAnchors.length]?.canonical;
        if (!candidateAnchor || candidateAnchor === previousAnchor) continue;
        selected = patternChoice.categories;
        startAnchor = candidateAnchor;
        break;
      }
    }
    if (startAnchor) break;
  }
  selected ??= ['city','city','city'];
  startAnchor ||= 'Eiffel Tower';
  const puzzle: ChainPuzzle = { id: `chain-${date}`, title: ['The Letter Trail','Around the World','Wildlife Chain','Everyday Links','City to Nature','Screen to Street'][preferred % 6], categories: selected, startAnchor, fallbacks: ['', '', ''], bankVersion: 'geonames-v1' };
  puzzleCache.set(date, puzzle);
  return puzzle;
}
