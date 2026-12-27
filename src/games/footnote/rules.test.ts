import { describe, expect, it } from 'vitest';
import { connectionForGuess, footnotePromptsForDate, footnotePuzzleForDate, footnotePuzzles, isAcceptedConnection, normalizeConnection, type FootnotePuzzle } from './rules';
import { tierForConnection } from './FootnoteGame';

describe('Footnote verified connection rules', () => {
  it('normalizes case, accents, punctuation and spaces without broad fuzzy matching', () => {
    expect(normalizeConnection('  RÉTROGRADE—ROTATION! ')).toBe('retrograde rotation');
    expect(isAcceptedConnection('RETROGRADE, rotation', footnotePuzzleForDate('2026-12-25'))).toBe(true);
    expect(isAcceptedConnection('retrograde planets', footnotePuzzleForDate('2026-12-25'))).toBe(false);
  });

  it('accepts more than one independently curated connection for a clue set', () => {
    const puzzle = footnotePuzzleForDate('2026-12-26');
    expect(connectionForGuess('landmarks in Paris', puzzle)?.explanation).toContain('Paris');
    expect(connectionForGuess('Paris cultural landmarks', puzzle)?.explanation).toContain('Paris');
    expect(connectionForGuess('along the Seine', puzzle)?.explanation).toContain('banks of the Seine');
    expect(connectionForGuess('UNESCO World Heritage site', puzzle)?.sources).toContain('https://whc.unesco.org/en/list/600');
    for (const wording of ['Paris', 'Paris France', 'in Paris', 'all are in Paris', 'they are all in Paris']) {
      expect(isAcceptedConnection(wording, puzzle)).toBe(true);
    }
    expect(isAcceptedConnection('not on the Seine', puzzle)).toBe(false);
    expect(isAcceptedConnection('all are near the Eiffel Tower', puzzle)).toBe(false);
    expect(puzzle.connections.map((connection, index) => tierForConnection(connection, index, puzzle))).toEqual(['common','uncommon','rare']);
  });

  it('counts the historical metro fact separately and marks its verified surprise Special', () => {
    const puzzle = footnotePuzzleForDate('2027-01-01');
    expect(puzzle.id).toBe('city-metros');
    expect(puzzle.connections).toHaveLength(5);
    const answer = connectionForGuess('all had metro railways by 1904', puzzle);
    expect(answer?.special).toBe(true);
    expect(answer?.sources).toHaveLength(3);
  });

  it('gives every future Footnote prompt distinct sourced connections', () => {
    for (const puzzle of footnotePuzzles.filter((candidate) => candidate.date > '2026-12-26')) {
      expect(new Set(puzzle.connections.map((connection) => normalizeConnection(connection.explanation))).size).toBeGreaterThanOrEqual(2);
      const minimumSources = puzzle.date >= '2027-01-19' ? 1 : 3;
      expect(puzzle.connections.every((connection) => (connection.sources?.length ?? 0) >= minimumSources)).toBe(true);
      expect(puzzle.connections.every((connection) => connection.sources?.every((source) => source.startsWith('https://')))).toBe(true);
    }
  });

  it('covers every scheduled Footnote prompt with an exact authored answer and rejects unrelated guesses', () => {
    const first = Date.parse('2026-12-25T00:00:00Z');
    const dayCount = footnotePuzzles.length;
    for (let offset = 0; offset < dayCount; offset += 1) {
      const date = new Date(first + offset * 86_400_000).toISOString().slice(0, 10);
      const prompts = footnotePromptsForDate(date);
      expect(prompts, date).toHaveLength(3);
      for (const puzzle of prompts) {
        expect(puzzle.connections.length, `${date}/${puzzle.id}: distinct facts`).toBeGreaterThanOrEqual(2);
        for (const connection of puzzle.connections) {
          for (const alias of connection.aliases) {
            expect(connectionForGuess(alias, puzzle), `${date}/${puzzle.id}: ${alias}`).toBe(connection);
          }
        }
        expect(connectionForGuess(`unverified unrelated guess ${date}`, puzzle), `${date}/${puzzle.id}: rejected input`).toBeUndefined();
        expect(connectionForGuess('not ' + puzzle.connections[0].aliases[0], puzzle), `${date}/${puzzle.id}: negation`).toBeUndefined();
      }
    }
  });

  it('provides three genuinely different supported connections on the expanded upcoming prompts', () => {
    for (const date of ['2026-12-27','2026-12-29','2027-01-04']) {
      const puzzle = footnotePuzzleForDate(date);
      expect(puzzle.connections.length, date).toBeGreaterThanOrEqual(3);
      expect(new Set(puzzle.connections.map((connection) => normalizeConnection(connection.explanation))).size).toBe(puzzle.connections.length);
      expect(puzzle.connections.every((connection) => (connection.sources?.length ?? 0) >= 3)).toBe(true);
    }
    expect(connectionForGuess('mammals', footnotePuzzleForDate('2026-12-27'))).toBeDefined();
    expect(connectionForGuess('each is in the Olympic programme', footnotePuzzleForDate('2026-12-29'))).toBeDefined();
    expect(connectionForGuess('each appears at the Olympic Games', footnotePuzzleForDate('2027-01-04'))).toBeDefined();
  });

  it('accepts the verified men’s and women’s Olympic-events phrasing for all three sports', () => {
    const puzzle = footnotePromptsForDate('2026-12-27').find((candidate) => candidate.id === 'team-ball-sports')!;
    const answer = puzzle.connections.find((connection) => connection.explanation.includes('Olympic sports programme'))!;
    for (const phrase of [
      "all three have men's and women's Olympic events",
      'All three have men’s and women’s Olympic events',
      "they each have men's and women's events at the Olympics",
    ]) expect(connectionForGuess(phrase, puzzle)).toBe(answer);
    expect(connectionForGuess('all three do not have men’s and women’s Olympic events', puzzle)).toBeUndefined();
    expect(connectionForGuess('all three have men’s and women’s Olympic events for hockey', puzzle)).toBeUndefined();
  });

  it('accepts a small spelling error but rejects negated and clue-only guesses', () => {
    const puzzle = footnotePuzzleForDate('2026-12-26');
    expect(isAcceptedConnection('Pariss', puzzle)).toBe(true);
    expect(isAcceptedConnection('Prais', puzzle)).toBe(true);
    expect(isAcceptedConnection('Pariss', puzzle)).toBe(true);
    expect(isAcceptedConnection('Paris', puzzle)).toBe(true);
    expect(isAcceptedConnection('not Paris', puzzle)).toBe(false);
    expect(isAcceptedConnection('all are not in Paris', puzzle)).toBe(false);
    expect(isAcceptedConnection('the Eiffel Tower is in Paris', puzzle)).toBe(false);
    expect(isAcceptedConnection('London', puzzle)).toBe(false);
  });

  it('accepts controlled natural phrasings, articles, plurals and accents after exact aliases', () => {
    const paris = footnotePuzzleForDate('2026-12-26');
    expect(connectionForGuess('all three are landmarks in Paris', paris)?.explanation).toContain('Paris');
    expect(connectionForGuess('they are all the landmarks in Paris', paris)?.explanation).toContain('Paris');
    expect(connectionForGuess('they all are in Paris', paris)?.explanation).toContain('Paris');
    expect(connectionForGuess('all three are UNESCO World Heritage sites', paris)?.explanation).toContain('UNESCO');
    const citrus = footnotePuzzles.find((puzzle) => puzzle.id === 'citrus-fruit')!;
    expect(connectionForGuess('they are all HÉSPERIDIA', citrus)?.special).toBe(true);
    expect(connectionForGuess('citrus fruits', citrus)).toBeDefined();
  });

  it('resolves all six authored “without” aliases before the negation guard', () => {
    const navigation = footnotePuzzles.find((puzzle) => puzzle.id === 'maps-and-navigation')!;
    const oldPlanets = footnotePuzzles.find((puzzle) => puzzle.id === 'solar-neighbors')!;
    const innerPlanets = footnotePuzzles.find((puzzle) => puzzle.id === 'inner-planets')!;
    const cases = [
      [navigation, 'they work without electricity'],
      [navigation, 'they work without electrical power'],
      [oldPlanets, 'can be seen without a telescope'],
      [oldPlanets, 'visible without a telescope'],
      [innerPlanets, 'seen without a telescope'],
      [innerPlanets, 'visible from earth without a telescope'],
    ] as const;
    for (const [puzzle, alias] of cases) {
      const expected = puzzle.connections.find((connection) => connection.aliases.includes(alias));
      expect(expected, `${puzzle.id}: authored alias exists`).toBeDefined();
      expect(connectionForGuess(alias, puzzle), `${puzzle.id}: ${alias}`).toBe(expected);
    }
    expect(connectionForGuess('they work without batteries', navigation)).toBeUndefined();
    expect(connectionForGuess('visible without binoculars', oldPlanets)).toBeUndefined();
  });

  it('resolves every authored alias exactly and rejects exact aliases authored for multiple facts', () => {
    for (const puzzle of footnotePuzzles) {
      const owners = new Map<string, Set<FootnotePuzzle['connections'][number]>>();
      for (const connection of puzzle.connections) for (const alias of connection.aliases) {
        const normalized = normalizeConnection(alias);
        expect(normalized, `${puzzle.id}: authored alias is nonempty after normalization`).not.toBe('');
        const matches = owners.get(normalized) ?? new Set();
        matches.add(connection);
        owners.set(normalized, matches);
      }
      for (const [alias, matches] of owners) {
        const guess = puzzle.connections.flatMap((connection) => connection.aliases).find((candidate) => normalizeConnection(candidate) === alias)!;
        const actual = connectionForGuess(guess, puzzle);
        if (matches.size === 1) expect(actual, `${puzzle.id}: ${guess}`).toBe([...matches][0]);
        else expect(actual, `${puzzle.id}: ambiguous ${guess}`).toBeUndefined();
      }
    }
  });

  it('does not match negation, arbitrary substring, clue-only claims or ambiguous fuzzy spellings', () => {
    const paris = footnotePuzzleForDate('2026-12-26');
    for (const guess of ['not Paris', 'they are not all in Paris', 'without Paris', 'no connection to Paris', 'isn’t in Paris', 'Parisian-ish', 'the Eiffel Tower']) {
      expect(connectionForGuess(guess, paris), guess).toBeUndefined();
    }
    const synthetic: FootnotePuzzle = { ...paris, connections: [
      { aliases: ['Paris'], explanation: 'First exact answer' },
      { aliases: ['Paria'], explanation: 'Second nearby answer' },
    ] };
    expect(connectionForGuess('Paris', synthetic)?.explanation).toBe('First exact answer');
    expect(connectionForGuess('Parib', synthetic)).toBeUndefined();
    const ambiguousNegatedExact: FootnotePuzzle = { ...paris, connections: [
      { aliases: ['without electricity'], explanation: 'First fact' },
      { aliases: ['WITHOUT electricity'], explanation: 'Second fact' },
    ] };
    expect(connectionForGuess('without electricity', ambiguousNegatedExact)).toBeUndefined();
  });

  it('rotates the sourced sample puzzle bank daily', () => {
    expect(footnotePuzzleForDate('2026-12-25').id).not.toBe(footnotePuzzleForDate('2026-12-26').id);
    expect(footnotePuzzleForDate('2027-01-10').id).toBe('solar-neighbors');
    expect(footnotePuzzleForDate('2027-01-11').id).toBe('world-museums');
    expect(footnotePuzzleForDate('2027-01-12').id).toBe('net-sports');
  });

  it('keeps exactly three distinct prompts per UTC day and retains the dated first prompt', () => {
    const prompts = footnotePromptsForDate('2026-12-26');
    expect(prompts).toHaveLength(3);
    expect(prompts[0].id).toBe('paris-landmarks');
    expect(new Set(prompts.map((puzzle) => puzzle.id)).size).toBe(3);
    expect(prompts.every((puzzle) => puzzle.clues.length === 3 && puzzle.connections.length >= 1)).toBe(true);
  });

  it('preserves historical prompt order and gives seven future days fresh, non-overlapping triples', () => {
    expect(footnotePromptsForDate('2026-12-24').map((prompt) => prompt.id)).toEqual(['net-sports', 'reverse-spin', 'paris-landmarks']);
    expect(footnotePromptsForDate('2026-12-25').map((prompt) => prompt.id)).toEqual(['reverse-spin', 'paris-landmarks', 'echo-location']);
    expect(footnotePromptsForDate('2026-12-26').map((prompt) => prompt.id)).toEqual(['paris-landmarks', 'echo-location', 'botanical-fruit']);
    const historic = new Set(['reverse-spin', 'paris-landmarks', 'echo-location', 'botanical-fruit']);
    const days = Array.from({ length: 7 }, (_, offset) => {
      const date = new Date(Date.parse('2026-12-27T00:00:00Z') + offset * 86_400_000).toISOString().slice(0, 10);
      return footnotePromptsForDate(date);
    });
    for (const prompts of days) {
      expect(prompts).toHaveLength(3);
      expect(new Set(prompts.map((prompt) => prompt.id)).size).toBe(3);
      expect(prompts.every((prompt) => !historic.has(prompt.id))).toBe(true);
    }
    for (let day = 1; day < days.length; day += 1) {
      expect(days[day].some((prompt) => days[day - 1].some((previous) => previous.id === prompt.id))).toBe(false);
    }
    expect(new Set(days.flat().map((prompt) => prompt.id)).size).toBe(21);
  });

  it('runs a second fresh, source-backed 21-prompt batch on Jan 3-9 without changing Dec 27-Jan 2 or Jan 10 routing', () => {
    const priorIds = new Set(Array.from({ length: 7 }, (_, offset) => {
      const date = new Date(Date.parse('2026-12-27T00:00:00Z') + offset * 86_400_000).toISOString().slice(0, 10);
      return footnotePromptsForDate(date).map((puzzle) => puzzle.id);
    }).flat());
    const days = Array.from({ length: 7 }, (_, offset) => {
      const date = new Date(Date.parse('2027-01-03T00:00:00Z') + offset * 86_400_000).toISOString().slice(0, 10);
      return footnotePromptsForDate(date);
    });
    const ids = days.flat().map((puzzle) => puzzle.id);
    expect(ids).toHaveLength(21);
    expect(new Set(ids).size).toBe(21);
    expect(ids.every((id) => !priorIds.has(id))).toBe(true);
    expect(ids.slice(0, 3)).toEqual(['farther-than-mars', 'names-in-science', 'citrus-cousins']);
    for (const puzzle of days.flat()) {
      expect(puzzle.connections.length, puzzle.id).toBeGreaterThanOrEqual(3);
      expect(puzzle.connections.length, puzzle.id).toBeLessThanOrEqual(5);
      expect(puzzle.connections.every((connection) => (connection.sources?.length ?? 0) >= 1)).toBe(true);
      expect(puzzle.connections.every((connection) => connection.sources?.every((source) => source.startsWith('https://')))).toBe(true);
      expect(new Set(puzzle.connections.map((connection) => normalizeConnection(connection.explanation))).size).toBe(puzzle.connections.length);
      const clueNames = new Set(puzzle.clues.map((clue) => normalizeConnection(clue.name)));
      expect(puzzle.connections.every((connection) => connection.aliases.every((alias) => !clueNames.has(normalizeConnection(alias))))).toBe(true);
      expect(puzzle.connections.every((connection, index) => Boolean(tierForConnection(connection, index, puzzle)))).toBe(true);
    }
    expect(footnotePromptsForDate('2027-01-10').map((puzzle) => puzzle.id)).toEqual(['team-ball-sports', 'world-heritage', 'plant-drinks']);
  });

  it('keeps tomorrow’s three puzzles at three to five distinct sourced connections', () => {
    const tomorrow = footnotePromptsForDate('2026-12-27');
    expect(tomorrow.map((puzzle) => puzzle.id)).toEqual(['team-ball-sports', 'world-heritage', 'plant-drinks']);
    for (const puzzle of tomorrow) {
      expect(puzzle.connections.length, puzzle.id).toBeGreaterThanOrEqual(3);
      expect(puzzle.connections.length, puzzle.id).toBeLessThanOrEqual(5);
      expect(new Set(puzzle.connections.map((connection) => normalizeConnection(connection.explanation))).size).toBe(puzzle.connections.length);
      expect(puzzle.connections.every((connection) => (connection.sources?.length ?? 0) >= 1)).toBe(true);
      expect(puzzle.connections.every((connection, index) => Boolean(tierForConnection(connection, index, puzzle)))).toBe(true);
    }
  });

  it('reports broad factual coverage across the seven future triples without padding aliases as facts', () => {
    const dates = Array.from({ length: 7 }, (_, offset) => new Date(Date.parse('2026-12-27T00:00:00Z') + offset * 86_400_000).toISOString().slice(0, 10));
    const counts = dates.map((date) => footnotePromptsForDate(date).map((puzzle) => puzzle.connections.length));
    expect(counts).toEqual([[5,5,5],[5,3,4],[5,5,5],[5,4,3],[5,5,5],[5,5,5],[5,5,5]]);
    for (const date of dates) for (const puzzle of footnotePromptsForDate(date)) {
      expect(new Set(puzzle.connections.map((connection) => normalizeConnection(connection.explanation))).size).toBe(puzzle.connections.length);
      expect(puzzle.connections.length).toBeGreaterThanOrEqual(3);
      expect(puzzle.connections.length).toBeLessThanOrEqual(5);
      expect(puzzle.connections.every((connection) => (connection.sources?.length ?? 0) >= 1)).toBe(true);
    }
  });

  it('accepts supported alternate wording for the revised prompts and rejects unrelated claims', () => {
    const cheeses = footnotePromptsForDate('2027-01-03')[2];
    const observatories = footnotePromptsForDate('2027-01-05')[1];
    const migration = footnotePromptsForDate('2027-01-07')[0];
    const chess = footnotePromptsForDate('2027-01-08')[1];
    expect(connectionForGuess('cheeses with protected designations of origin', cheeses)).toBeDefined();
    expect(connectionForGuess('Feta', cheeses)).toBeUndefined();
    expect(connectionForGuess('each cheese has protected origin status', cheeses)).toBeDefined();
    expect(connectionForGuess('each telescope has a human namesake', observatories)).toBeDefined();
    expect(connectionForGuess('their namesakes', observatories)).toBeDefined();
    expect(connectionForGuess('migration across country borders', migration)).toBeDefined();
    expect(connectionForGuess('the migration routes cross borders', migration)).toBeDefined();
    expect(connectionForGuess('they migrate through international waters', migration)).toBeUndefined();
    expect(connectionForGuess('distinct legal movement patterns', chess)).toBeDefined();
    expect(connectionForGuess('the rook was a medieval tower', chess)).toBeUndefined();
    expect(connectionForGuess('same debut date', footnotePromptsForDate('2027-01-04')[2])).toBeUndefined();
    expect(connectionForGuess('they are not protected cheeses', cheeses)).toBeUndefined();
    expect(connectionForGuess('somewhere near a desert', footnotePromptsForDate('2027-01-09')[2])).toBeUndefined();
  });

  it('accepts one ordinary Common answer for every Jan 3-9 puzzle without widening matching', () => {
    const ordinaryAnswers = [
      ['farther-than-mars', 'NASA probes'],
      ['names-in-science', 'scientists'],
      ['citrus-cousins', 'cheese'],
      ['stone-and-sun', 'pyramids'],
      ['worlds-on-page', "children's books"],
      ['bowed-together', 'string instruments'],
      ['high-points', 'mountains'],
      ['three-observatories', 'space telescopes'],
      ['stories-in-motion', 'Pixar'],
      ['capital-waterways', 'rivers'],
      ['game-icons', 'video game characters'],
      ['lunar-missions', 'Moon missions'],
      ['seasonal-journeys', 'migrating animals'],
      ['three-volcanoes', 'volcanoes'],
      ['cut-through', 'canals'],
      ['river-mouths', 'deltas'],
      ['board-moves', 'chess pieces'],
      ['coffee-methods', 'coffee'],
      ['stage-favorites', 'musicals'],
      ['weather-readings', 'weather instruments'],
      ['drylands', 'deserts'],
    ] as const;
    expect(ordinaryAnswers).toHaveLength(21);
    for (const [id, guess] of ordinaryAnswers) {
      const puzzle = footnotePuzzles.find((candidate) => candidate.id === id)!;
      const result = connectionForGuess(guess, puzzle);
      expect(result, `${id}: ${guess}`).toBe(puzzle.connections[0]);
      expect(tierForConnection(result!, puzzle.connections.indexOf(result!), puzzle)).toBe('common');
    }

    const cheesePuzzle = footnotePuzzles.find((candidate) => candidate.id === 'citrus-cousins')!;
    expect(connectionForGuess('PDO cheese', cheesePuzzle)?.tier).toBe('rare');
    expect(connectionForGuess('protected geographical indication cheeses', cheesePuzzle)).toBeUndefined();
    const musicals = footnotePuzzles.find((candidate) => candidate.id === 'stage-favorites')!;
    expect(connectionForGuess("their London productions opened in the West End", musicals)).toBeDefined();
    expect(connectionForGuess('first staged in London', musicals)).toBeUndefined();
    expect(connectionForGuess('London theatre debuts', musicals)).toBeUndefined();
  });

  it('accepts source-backed everyday phrasings for tomorrow and rejects negated or clue-only versions', () => {
    const [sports, heritage, drinks] = footnotePromptsForDate('2026-12-27');
    expect(connectionForGuess('all three are ball sports', sports)).toBeDefined();
    expect(connectionForGuess('they all have international federations', sports)).toBeDefined();
    expect(connectionForGuess('they are all sites in three countries', heritage)).toBeDefined();
    expect(connectionForGuess('all three have distinct serving traditions', drinks)).toBeDefined();
    for (const guess of ['not ball sports', 'they are not all historic sites', 'without caffeine', 'Basketball']) {
      expect(connectionForGuess(guess, guess === 'Basketball' ? sports : guess.includes('historic') ? heritage : guess.includes('caffeine') ? drinks : sports)).toBeUndefined();
    }
  });

  it('gives new broad prompts five sourced distinct facts and an editorial Special tier', () => {
    for (const id of ['cephalopods', 'citrus-fruit', 'inner-planets', 'fox-family', 'panthera-cats', 'flightless-birds']) {
      const puzzle = footnotePuzzles.find((candidate) => candidate.id === id)!;
      expect(puzzle.connections).toHaveLength(5);
      expect(new Set(puzzle.connections.map((connection) => normalizeConnection(connection.explanation))).size).toBe(5);
      expect(puzzle.connections.every((connection) => connection.sources?.length === 3 && (connection.tier || connection.special))).toBe(true);
      expect(puzzle.connections.every((connection) => connection.aliases.length >= 4)).toBe(true);
    }
    const citrus = footnotePuzzles.find((puzzle) => puzzle.id === 'citrus-fruit')!;
    const special = citrus.connections.find((connection) => connection.special);
    expect(special && tierForConnection(special, citrus.connections.indexOf(special), citrus)).toBe('special');
    const birds = footnotePuzzles.find((puzzle) => puzzle.id === 'flightless-birds')!;
    expect(connectionForGuess('they are all unable to fly', birds)).toBeDefined();
  });

  it('keeps upcoming clue facts sourced and aliases precise', () => {
    for (const puzzle of footnotePuzzles) {
      expect(puzzle.clues).toHaveLength(3);
      expect(puzzle.clues.every((clue) => clue.fact && clue.source.startsWith('https://'))).toBe(true);
      expect(puzzle.connections.every((connection) => connection.aliases.length >= 4)).toBe(true);
      expect(puzzle.connections.every((connection) => connection.aliases.every((alias) => alias.trim() === alias && alias.length > 0))).toBe(true);
      expect(puzzle.connections.every((connection) => connection.aliases.every((alias) => !/\b(?:not|never|except)\b/i.test(alias)))).toBe(true);
    }
  });

  it('gives the new future prompts five independently verified common connections', () => {
    for (const date of ['2027-01-10','2027-01-11','2027-01-12']) {
      const puzzle = footnotePuzzleForDate(date);
      expect(puzzle.connections, date).toHaveLength(5);
      expect(new Set(puzzle.connections.map((connection) => normalizeConnection(connection.explanation))).size).toBe(5);
      expect(puzzle.connections.every((connection) => connection.sources?.length === 3)).toBe(true);
      expect(puzzle.connections.every((connection) => connection.aliases.length >= 4)).toBe(true);
    }
    expect(connectionForGuess('all orbit the Sun', footnotePuzzleForDate('2027-01-10'))).toBeDefined();
    expect(connectionForGuess('they have ancient Egyptian collections', footnotePuzzleForDate('2027-01-11'))).toBeDefined();
    expect(connectionForGuess('each sport can be played in doubles', footnotePuzzleForDate('2027-01-12'))).toBeDefined();
    expect(connectionForGuess('they are not museums', footnotePuzzleForDate('2027-01-11'))).toBeUndefined();
    expect(connectionForGuess('not a planet', footnotePuzzleForDate('2027-01-10'))).toBeUndefined();
  });

  it('rejects unrelated short real words while permitting obvious typing slips', () => {
    const [sports, , drinks] = footnotePromptsForDate('2026-12-27');
    for (const guess of ['pants', 'planes', 'all of these are pants']) {
      expect(connectionForGuess(guess, drinks), guess).toBeUndefined();
    }
    for (const guess of ['ports', 'spots', 'sorts', 'all of these are ports']) {
      expect(connectionForGuess(guess, sports), guess).toBeUndefined();
    }
    for (const guess of ['plants', 'palnts', 'plantss', 'all of these are plants']) {
      expect(connectionForGuess(guess, drinks), guess).toBe(connectionForGuess('plants', drinks));
    }
    for (const guess of ['sports', 'sporst', 'sportss', 'all of these are sports']) {
      expect(connectionForGuess(guess, sports), guess).toBe(connectionForGuess('sports', sports));
    }
  });

  it('accepts everyday connections and natural phrasings for all 46 puzzle sets', () => {
    const everyday: Record<string, string> = {
      'reverse-spin': 'solar system', 'paris-landmarks': 'France', 'echo-location': 'mammals',
      'botanical-fruit': 'fruits', 'team-ball-sports': 'sports', 'world-heritage': 'famous landmarks',
      'plant-drinks': 'plants', 'city-metros': 'cities', pollinators: 'fly', 'egg-layers': 'eggs',
      'net-games': 'nets', 'three-rivers': 'rivers', 'disney-animation': 'Disney',
      'wheeled-transport': 'wheels', 'maps-and-navigation': 'directions', 'eating-utensils': 'utensils',
      'solar-neighbors': 'planets', 'world-museums': 'museums', 'net-sports': 'nets',
      cephalopods: 'sea creatures', 'citrus-fruit': 'fruit', 'inner-planets': 'planets',
      'fox-family': 'fox', 'panthera-cats': 'big cats', 'flightless-birds': 'birds',
      'farther-than-mars': 'spacecraft', 'names-in-science': 'physicists', 'citrus-cousins': 'dairy',
      'stone-and-sun': 'Egyptian pyramids', 'worlds-on-page': 'books', 'bowed-together': 'instruments',
      'high-points': 'mountains', 'three-observatories': 'telescopes', 'stories-in-motion': 'animated movies',
      'capital-waterways': 'European rivers', 'game-icons': 'video games', 'lunar-missions': 'Apollo',
      'seasonal-journeys': 'migration', 'three-volcanoes': 'volcanoes', 'cut-through': 'waterways',
      'river-mouths': 'river deltas', 'board-moves': 'chess', 'coffee-methods': 'coffee',
      'stage-favorites': 'stage shows', 'weather-readings': 'measuring instruments', drylands: 'deserts',
    };
    expect(Object.keys(everyday)).toHaveLength(footnotePuzzles.length);
    for (const puzzle of footnotePuzzles) {
      const phrase = everyday[puzzle.id];
      const expected = connectionForGuess(phrase, puzzle);
      expect(expected, puzzle.id).toBeDefined();
      for (const wording of [`they're all ${phrase}`, `all three ${phrase}`, `all of these are ${phrase}`]) {
        expect(connectionForGuess(wording, puzzle), `${puzzle.id}: ${wording}`).toBe(expected);
      }
      expect(connectionForGuess(`not ${phrase}`, puzzle), puzzle.id).toBeUndefined();
    }
    const drinks = footnotePuzzles.find((p) => p.id === 'plant-drinks')!;
    for (const guess of ['plants', 'plant based', 'they all come from plants', 'all three come from plants']) {
      expect(connectionForGuess(guess, drinks)?.explanation).toContain('come from plants');
    }
    for (const guess of ['caffeine', 'hot drinks', 'drinks']) expect(connectionForGuess(guess, drinks)).toBeDefined();
    for (const guess of ['not plants', 'plants and metal', 'coffee', 'all three are animals', 'things']) expect(connectionForGuess(guess, drinks)).toBeUndefined();
  });
});
