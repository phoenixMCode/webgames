import { describe, expect, it } from 'vitest';
import { chainAlternativeRoutes, chainAnswers, chainCoverageForDate, chainLetter, chainPool, chainPuzzleForDate, chainResolve, chainStarts } from './chain';

describe('Domino active typed-chain v2 coverage', () => {
  it('preserves the historical anchors, categories and city answer IDs', () => {
    expect(chainPuzzleForDate('2026-12-25')).toMatchObject({ startAnchor: 'Eiffel Tower', categories: ['city','country','country'], bankVersion: 'legacy' });
    expect(chainPuzzleForDate('2026-12-26')).toMatchObject({ startAnchor: 'Rotterdam', categories: ['country','animal','object'], bankVersion: 'legacy' });
    for (const id of ['city-01','city-17','city-36']) expect(chainAnswers.city.find((answer) => answer.id === id)).toBeDefined();
    expect(chainAnswers.city.find((answer) => answer.canonical === 'Rome')?.tier).toBe('common');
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
