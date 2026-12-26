import { describe, expect, it } from 'vitest';
import { chainAlternativeRoutes, chainAnswers, chainCoverageForDate, chainLetter, chainPool, chainPuzzleForDate, chainResolve, chainStarts } from './chain';

describe('Domino letter chain', () => {
  it('uses the required last letter: Eiffel Tower -> R accepts Rome and rejects Paris', () => {
    const puzzle = chainPuzzleForDate('2026-12-25');
    expect(puzzle.startAnchor).toBe('Eiffel Tower');
    expect(chainLetter(puzzle.startAnchor)).toBe('R');
    expect(chainResolve('Rome', 'city', 'R', 'country').answer?.canonical).toBe('Rome');
    expect(chainResolve('Paris', 'city', 'R', 'country').answer).toBeUndefined();
  });

  it('keeps all displayed first-round answers reachable through the remaining category pools', () => {
    for (const date of ['2026-12-25','2026-12-26','2026-12-27','2026-12-28','2026-12-29','2026-12-30','2026-12-31']) {
      const puzzle = chainPuzzleForDate(date);
      const firstLetter = chainLetter(puzzle.startAnchor);
      const firstPool = chainPool(puzzle.categories[0], firstLetter, puzzle.categories[1], [], puzzle.categories[2]);
      expect(firstPool.length, `${date} first prompt`).toBeGreaterThanOrEqual(5);
      for (const first of firstPool) {
        const secondPool = chainPool(puzzle.categories[1], chainLetter(first.canonical), puzzle.categories[2], [first.id]);
        expect(secondPool.length, `${date} after ${first.canonical}`).toBeGreaterThan(0);
      }
    }
  });

  it('reports per-prompt viable answers and complete three-stop paths for upcoming days', () => {
    for (const date of ['2026-12-25','2026-12-26','2026-12-27','2026-12-28','2026-12-29','2026-12-30','2026-12-31']) {
      const report = chainCoverageForDate(date);
      expect(report.firstChoices, `${date} first-answer pool`).toBeGreaterThanOrEqual(5);
      expect(report.minSecondChoices, `${date} second-stop reachability`).toBeGreaterThan(0);
      expect(report.minThirdChoices, `${date} final-stop reachability`).toBeGreaterThan(0);
      expect(report.completePaths, `${date} full paths`).toBeGreaterThanOrEqual(report.firstChoices);
    }
  });

  it('selects broader branches for future prompts without rewriting the two already-live puzzle dates', () => {
    expect(chainPuzzleForDate('2026-12-25')).toMatchObject({ startAnchor: 'Eiffel Tower', categories: ['city','country','country'] });
    expect(chainPuzzleForDate('2026-12-26')).toMatchObject({ startAnchor: 'Rotterdam', categories: ['country','animal','object'] });
    for (const date of ['2026-12-27','2026-12-28','2026-12-29','2026-12-30','2026-12-31','2027-01-01','2027-01-02']) {
      const report = chainCoverageForDate(date);
      expect(report.minSecondChoices, `${date} minimum second-stop branches`).toBeGreaterThan(0);
    }
    expect(chainCoverageForDate('2026-12-27').minSecondChoices).toBeGreaterThanOrEqual(8);
  });

  it('rotates only among category sequences with real reachable continuations', () => {
    const categories = ['2026-12-25','2026-12-26','2026-12-27','2026-12-28','2026-12-29','2026-12-30'].map((date) => chainPuzzleForDate(date).categories.join('/'));
    expect(new Set(categories).size).toBeGreaterThanOrEqual(4);
  });

  it('offers distinct source-backed alternative chains only after a run can reveal them', () => {
    const puzzle = chainPuzzleForDate('2026-12-25');
    const alternatives = chainAlternativeRoutes(puzzle, ['city-17','eth','alb']);
    expect(alternatives).toHaveLength(3);
    expect(alternatives.every((route) => route.length === 3 && new Set(route.map((answer) => answer.id)).size === 3)).toBe(true);
    expect(alternatives.flat().every((answer) => answer.source.startsWith('https://'))).toBe(true);
  });

  it('exposes broad, distinct banks rather than counting aliases as choices', () => {
    expect(chainAnswers.country.length).toBeGreaterThanOrEqual(190);
    expect(chainAnswers.city.length).toBeGreaterThanOrEqual(36);
    expect(chainAnswers.animal.length).toBeGreaterThanOrEqual(30);
    expect(new Set(chainAnswers.country.map((answer) => answer.id)).size).toBe(chainAnswers.country.length);
    expect(chainAnswers.country.some((answer) => answer.tier === 'deep-cut')).toBe(true);
  });

  it('canonicalizes exact recognized spellings and preserves an unrecognized string', () => {
    const resolved = chainResolve('rome', 'city', 'R', 'country');
    expect(resolved.answer?.canonical).toBe('Rome');
    expect(chainResolve('Atlantis', 'city', 'R', 'country').answer).toBeUndefined();
    expect(chainStarts('Éire')).toBe('E');
  });
});
