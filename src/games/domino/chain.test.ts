import { describe, expect, it } from 'vitest';
import { chainAlternativeRoutes, chainAnswers, chainCoverageForDate, chainLetter, chainPool, chainPuzzleForDate, chainResolve, chainStarts } from './chain';

describe('Domino active typed-chain v2 coverage', () => {
  it('preserves the historical anchors, categories and city answer IDs', () => {
    expect(chainPuzzleForDate('2026-12-25')).toMatchObject({ startAnchor: 'Eiffel Tower', categories: ['city','country','country'], bankVersion: 'legacy' });
    expect(chainPuzzleForDate('2026-12-26')).toMatchObject({ startAnchor: 'Rotterdam', categories: ['country','animal','object'], bankVersion: 'legacy' });
    for (const id of ['city-01','city-17','city-36']) expect(chainAnswers.city.find((answer) => answer.id === id)).toBeDefined();
    expect(chainAnswers.city.find((answer) => answer.canonical === 'Rome')?.tier).toBe('common');
    expect(chainAnswers.city.find((answer) => answer.canonical === 'Oslo')?.tier).toBe('common');
    expect(chainAnswers.object.find((answer) => answer.id === 'jukebox')?.tier).toBe('common');
    expect(chainAnswers.object.find((answer) => answer.id === 'electric-scooter')?.tier).toBe('common');
    expect(chainPool('animal','G',undefined,[],undefined,1,1,'legacy').some((answer) => answer.canonical === 'Goat')).toBe(false);
    expect(chainPool('animal','G').some((answer) => answer.canonical === 'Goat')).toBe(true);
    expect(chainPool('object','L',undefined,[],undefined,1,1,'legacy').some((answer) => answer.canonical === 'Laptop computer')).toBe(false);
  });

  it('uses the last letter and avoids silently accepting an ineligible city', () => {
    expect(chainLetter('Eiffel Tower')).toBe('R');
    expect(chainResolve('Rome', 'city', 'R', 'country').answer?.canonical).toBe('Rome');
    expect(chainResolve('Paris', 'city', 'R', 'country').answer).toBeUndefined();
    expect(chainResolve('Atlantis', 'city', 'R', 'country').answer).toBeUndefined();
  });

  it('accepts a unique minor spelling correction but leaves ambiguous and unknown entries unresolved', () => {
    expect(chainResolve('Romm', 'city', 'R', undefined, [], undefined, 1, 1, 'legacy').answer).toMatchObject({ canonical: 'Rome' });
    expect(chainResolve('Atlantis', 'city', 'R', undefined, [], undefined, 1, 1, 'legacy')).toEqual({ ambiguous: false });
    const legacyPool = chainPool('city', 'R', undefined, [], undefined, 1, 1, 'legacy');
    let ambiguousTypo: string | undefined;
    for (const answer of legacyPool) {
      const name = answer.canonical;
      for (let index = 1; index < name.length - 1 && !ambiguousTypo; index += 1) {
        const typo = `${name.slice(0, index)}x${name.slice(index + 1)}`;
        if (typo === name) continue;
        const matches = legacyPool.filter((candidate) => [candidate.canonical, ...(candidate.aliases ?? [])].some((entry) => entry.toLowerCase() === typo.toLowerCase()));
        if (matches.length) continue;
        const fuzzyMatches = legacyPool.filter((candidate) => {
          const result = chainResolve(typo, 'city', 'R', undefined, [], undefined, 1, 1, 'legacy');
          return result.ambiguous || result.answer?.id === candidate.id;
        });
        if (fuzzyMatches.length > 1) ambiguousTypo = typo;
      }
      if (ambiguousTypo) break;
    }
    if (ambiguousTypo) expect(chainResolve(ambiguousTypo, 'city', 'R', undefined, [], undefined, 1, 1, 'legacy')).toMatchObject({ ambiguous: true });
  });

  it('uses the licensed broad offline city bank and transparent source-derived size tiers', () => {
    expect(chainAnswers.city.length).toBeGreaterThanOrEqual(64_000);
    expect(new Set(chainAnswers.city.map((answer) => answer.id)).size).toBe(chainAnswers.city.length);
    expect(chainAnswers.city.every((answer) => answer.source.startsWith('https://'))).toBe(true);
    for (const city of ['Rome','Riyadh']) expect(chainAnswers.city.find((answer) => answer.canonical === city)?.tier).toBe('common');
    expect(chainAnswers.city.some((answer) => answer.tier === 'deep-cut')).toBe(true);
  });

  it('keeps familiar city rarity on the recognizable, source-identified city and accepts only qualified variants for it', () => {
    for (const city of ['London','Paris','Tokyo','New York City','Cairo','Delhi','Mumbai','Singapore','Seoul','Sydney','Mexico City','Lima','Buenos Aires','Toronto','Cape Town','Manila','Bogota','Rome','Rabat','Rio de Janeiro','Riyadh','Riga']) {
      expect(chainAnswers.city.find((answer) => answer.canonical === city)?.tier, city).toBe('common');
    }
    expect(chainResolve('Paris', 'city', 'P').answer).toMatchObject({ canonical: 'Paris', tier: 'common', source: 'https://www.wikidata.org/wiki/Q90' });
    expect(chainResolve('Paris, France', 'city', 'P').answer).toMatchObject({ canonical: 'Paris', tier: 'common' });
    expect(chainResolve('London, UK', 'city', 'L').answer).toMatchObject({ canonical: 'London', tier: 'common', source: 'https://www.wikidata.org/wiki/Q84' });
    expect(chainResolve('London, England', 'city', 'L').answer?.canonical).toBe('London');
    expect(chainResolve('London, Canada', 'city', 'L').answer).toBeUndefined();
    expect(chainResolve('Paris, Texas', 'city', 'P').answer).toBeUndefined();
    expect(chainResolve('Paris, France', 'city', 'P', undefined, [], undefined, 1, 1, 'legacy').answer).toMatchObject({ canonical: 'Paris', tier: 'common' });
    expect(chainResolve('London, UK', 'city', 'L', undefined, [], undefined, 1, 1, 'legacy').answer).toMatchObject({ canonical: 'London', tier: 'common' });
  });

  it('enforces at least five distinct reachable answers in every future prompt position', () => {
    const dates = Array.from({ length: 14 }, (_, index) => new Date(Date.UTC(2026, 11, 27 + index)).toISOString().slice(0, 10));
    const selectedPuzzles = dates.map((date) => chainPuzzleForDate(date));
    expect(new Set(selectedPuzzles.map((puzzle) => puzzle.startAnchor)).size).toBeGreaterThanOrEqual(5);
    expect(new Set(selectedPuzzles.map((puzzle) => puzzle.categories.join('->'))).size).toBeGreaterThanOrEqual(4);
    for (let index = 1; index < selectedPuzzles.length; index += 1) {
      expect(selectedPuzzles[index].startAnchor, `${dates[index]} anchor changes from previous day`).not.toBe(selectedPuzzles[index - 1].startAnchor);
    }
    for (const date of dates) {
      const puzzle = chainPuzzleForDate(date);
      expect(puzzle.bankVersion, date).toBe('geonames-v1');
      const report = chainCoverageForDate(date);
      expect(report.firstChoices, `${date} first prompt broad floor`).toBeGreaterThanOrEqual(20);
      expect(report.secondChoicesFloor, `${date} second prompt guaranteed floor`).toBeGreaterThanOrEqual(5);
      expect(report.thirdChoicesFloor, `${date} final prompt guaranteed floor`).toBeGreaterThanOrEqual(5);
      expect(report.completePathLowerBound, `${date} distinct complete routes lower bound`).toBeGreaterThanOrEqual(report.firstChoices * 25);
      console.info(`ACTIVE Domino ${date}: ${puzzle.categories.join(' -> ')} from ${puzzle.startAnchor}; ${report.firstChoices} distinct first answers; >=${report.secondChoicesFloor} next and >=${report.thirdChoicesFloor} final answers per reachable branch; >=${report.completePathLowerBound} distinct routes.`);
      const first = chainPool(puzzle.categories[0], chainLetter(puzzle.startAnchor), puzzle.categories[1], [], puzzle.categories[2], 5, 5, puzzle.bankVersion);
      for (const firstAnswer of first.slice(0, 8)) {
        const second = chainPool(puzzle.categories[1], chainLetter(firstAnswer.canonical), puzzle.categories[2], [firstAnswer.id], undefined, 5, 1, puzzle.bankVersion);
        expect(second.length, `${date} after ${firstAnswer.canonical}`).toBeGreaterThanOrEqual(5);
        for (const secondAnswer of second.slice(0, 3)) {
          expect(chainPool(puzzle.categories[2], chainLetter(secondAnswer.canonical), undefined, [firstAnswer.id, secondAnswer.id], undefined, 1, 1, puzzle.bankVersion).length).toBeGreaterThanOrEqual(5);
        }
      }
    }
  }, 20_000);

  it('checks accepted answers, common aliases and wrong inputs for every active daily prompt', () => {
    const dates = Array.from({ length: 14 }, (_, index) => new Date(Date.UTC(2026, 11, 27 + index)).toISOString().slice(0, 10));
    for (const date of dates) {
      const puzzle = chainPuzzleForDate(date);
      const pool = chainPool(puzzle.categories[0], chainLetter(puzzle.startAnchor), puzzle.categories[1], [], puzzle.categories[2], 5, 5, puzzle.bankVersion);
      expect(pool.length, `${date}: answer bank`).toBeGreaterThan(0);
      const common = pool.find((answer) => answer.tier === 'common') ?? pool[0];
      const rarer = pool.find((answer) => answer.tier === 'deep-cut' || answer.tier === 'rare') ?? pool.at(-1)!;
      for (const answer of new Map([common, rarer].map((candidate) => [candidate.id, candidate])).values()) {
        expect(chainResolve(answer.canonical, puzzle.categories[0], chainLetter(puzzle.startAnchor), puzzle.categories[1], [], puzzle.categories[2], 5, 5, puzzle.bankVersion).answer?.id).toBe(answer.id);
        for (const alias of answer.aliases ?? []) {
          expect(chainResolve(alias, puzzle.categories[0], chainLetter(puzzle.startAnchor), puzzle.categories[1], [], puzzle.categories[2], 5, 5, puzzle.bankVersion).answer?.id, `${date}: ${alias}`).toBe(answer.id);
        }
      }
      expect(chainResolve('unlisted answer', puzzle.categories[0], chainLetter(puzzle.startAnchor), puzzle.categories[1], [], puzzle.categories[2], 5, 5, puzzle.bankVersion).answer, `${date}: rejected input`).toBeUndefined();
    }
  });

  it('keeps the already selected future date anchors unchanged while city rarity is corrected', () => {
    const dates = Array.from({ length: 14 }, (_, index) => new Date(Date.UTC(2026, 11, 27 + index)).toISOString().slice(0, 10));
    expect(dates.map((date) => chainPuzzleForDate(date).startAnchor)).toEqual([
      'Cairo','Buenos Aires','Mexico City','Buenos Aires','Seoul','Singapore','Rabat','Mumbai','Manila','Buenos Aires','Mumbai','Buenos Aires','Seoul','Cape Town',
    ]);
  });

  it('keeps aliases from inflating answer choice counts and offers sourced alternate routes after play', () => {
    const puzzle = chainPuzzleForDate('2026-12-27');
    const first = chainPool(puzzle.categories[0], chainLetter(puzzle.startAnchor), puzzle.categories[1], [], puzzle.categories[2], 5, 5, puzzle.bankVersion);
    expect(new Set(first.map((answer) => answer.id)).size).toBe(first.length);
    const alternatives = chainAlternativeRoutes(puzzle, [], 3);
    expect(alternatives).toHaveLength(3);
    expect(alternatives.every((route) => route.length === 3 && new Set(route.map((answer) => answer.id)).size === 3)).toBe(true);
    expect(alternatives.flat().every((answer) => answer.source.startsWith('https://'))).toBe(true);
  }, 20_000);

  it('normalizes accents and retains real answer spellings', () => {
    expect(chainStarts('Éire')).toBe('E');
    expect(chainResolve('Bogotá', 'city', 'B').answer?.canonical).toBe('Bogota');
    expect(chainResolve('Rome', 'city', 'R').answer?.tier).toBe('common');
  });
});
