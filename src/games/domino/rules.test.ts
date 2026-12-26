import { describe, expect, it } from 'vitest';
import { dominoPuzzleForDate, dominoPuzzles, evaluateDominoRoute, resolveDominoNode, rewardDominoRoute, countValidDominoRoutes } from './rules';

describe('Domino sourced route rules', () => {
  it('accepts either curated four-stop route for the daily puzzle', () => {
    const puzzle = dominoPuzzleForDate('2026-12-25');
    for (const solution of puzzle.solutions) {
      expect(evaluateDominoRoute(solution, puzzle, false)).toMatchObject({ kind: 'scored', score: 5 });
    }
  });

  it('spends the wildcard for exactly one missing category without inventing links', () => {
    const puzzle = dominoPuzzleForDate('2026-12-25');
    const route = ['sun', 'venus', 'mars', 'inner-planets'];
    expect(evaluateDominoRoute(route, puzzle, false)).toMatchObject({ kind: 'missing-categories', missingCategories: ['system'] });
    expect(evaluateDominoRoute(route, puzzle, true)).toMatchObject({ kind: 'scored', score: 4, missingCategories: ['system'] });
  });

  it('recognizes valid routes in any category order and preserves wildcard scoring', () => {
    const today = dominoPuzzleForDate('2026-12-25');
    const alternate = ['inner-planets', 'mars', 'solar-system', 'sun'];
    expect(resolveDominoNode('Mars', today, 'system')).toMatchObject({ kind: 'matched', node: { id: 'mars' } });
    expect(evaluateDominoRoute(alternate, today, false)).toMatchObject({ kind: 'scored', score: 5 });

    const future = dominoPuzzleForDate('2027-01-09');
    expect(future.solutions.length).toBeGreaterThanOrEqual(19);
    const wildcardRoute = ['sun', 'solar-system', 'saturn', 'jupiter'];
    expect(evaluateDominoRoute(wildcardRoute, future, false)).toMatchObject({ kind: 'missing-categories', missingCategories: ['planet-group'] });
    expect(evaluateDominoRoute(wildcardRoute, future, true)).toMatchObject({ kind: 'scored', score: 4, missingCategories: ['planet-group'] });
  });

  it('uses estimated alternate-route counts and awards Special only for an unlisted verified path', () => {
    const narrow = dominoPuzzleForDate('2026-12-26');
    expect(countValidDominoRoutes(narrow)).toBe(1);
    expect(rewardDominoRoute(narrow.solutions[0], narrow, 5)).toMatchObject({ base: 5, bonus: 5, total: 10, tiers: ['deep-cut'] });

    const broad = dominoPuzzleForDate('2027-01-09');
    expect(countValidDominoRoutes(broad)).toBe(20);
    expect(rewardDominoRoute(broad.solutions[0], broad, 5)).toMatchObject({ base: 5, bonus: 0, total: 5, tiers: ['common'] });
    let specialRoute: string[] | undefined;
    for (const a of broad.poolIds) for (const b of broad.poolIds) for (const c of broad.poolIds) for (const d of broad.poolIds) {
      const route = [a, b, c, d];
      if (specialRoute || evaluateDominoRoute(route, broad, true).kind !== 'scored') continue;
      if (!broad.solutions.some((solution) => solution.join('|') === route.join('|'))) specialRoute = route;
    }
    expect(specialRoute).toBeDefined();
    const specialBase = evaluateDominoRoute(specialRoute!, broad, true);
    if (specialBase.kind !== 'scored') throw new Error('expected a valid linked special route');
    expect(rewardDominoRoute(specialRoute!, broad, specialBase.score)).toMatchObject({ base: specialBase.score, bonus: specialBase.score * 2, total: specialBase.score * 3, tiers: ['special'] });
    expect(rewardDominoRoute(['moon', 'voyager-2', 'jupiter', 'inner-planets'], narrow, 0)).toMatchObject({ total: 0, bonus: 0, tiers: [] });
  });

  it('requires four unique stops and a sourced link between every neighbor', () => {
    const puzzle = dominoPuzzleForDate('2026-12-25');
    expect(evaluateDominoRoute(['inner-planets'], puzzle, false).kind).toBe('incomplete');
    expect(evaluateDominoRoute(['inner-planets', 'venus', 'venus', 'sun'], puzzle, false).kind).toBe('duplicate');
    expect(evaluateDominoRoute(['moon', 'voyager-2', 'jupiter', 'inner-planets'], puzzle, false).kind).toBe('broken-link');
  });

  it('gives future continent prompts several distinct valid routes and broad stop choices', () => {
    for (const puzzle of dominoPuzzles.filter((candidate) => candidate.date >= '2026-12-27' && candidate.date <= '2027-01-08')) {
      expect(puzzle.solutions.length).toBeGreaterThanOrEqual(4);
      expect(countValidDominoRoutes(puzzle)).toBeGreaterThanOrEqual(4);
      for (let stop = 0; stop < 3; stop += 1) {
        expect(new Set(puzzle.solutions.map((route) => route[stop])).size).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it('rotates the curated puzzle bank by UTC day', () => {
    expect(dominoPuzzleForDate('2026-12-25').id).not.toBe(dominoPuzzleForDate('2026-12-26').id);
    expect(dominoPuzzleForDate('2027-01-09').id).toBe('saturn-route-16');
  });

  it('keeps every upcoming general-knowledge route sourced and solvable', () => {
    for (const puzzle of dominoPuzzles.slice(1)) {
      for (const solution of puzzle.solutions) {
        expect(evaluateDominoRoute(solution, puzzle, false)).toMatchObject({ kind: 'scored', score: 5 });
      }
    }
  });

  it('resolves complete aliases and a unique spelling correction without exposing suggestions', () => {
    const puzzle = dominoPuzzleForDate('2026-12-26');
    expect(resolveDominoNode('Pari', puzzle, 'city')).toMatchObject({ kind: 'matched', node: { id: 'paris' } });
    expect(resolveDominoNode('Frnce', puzzle, 'country')).toMatchObject({ kind: 'matched', node: { id: 'france' } });
    const usRoute = dominoPuzzleForDate('2026-12-30');
    for (const alias of ['USA', 'US', 'U.S.', 'U.S.A.', 'United States of America']) {
      expect(resolveDominoNode(alias, usRoute, 'country')).toMatchObject({ kind: 'matched', node: { id: 'united-states' } });
    }
    expect(resolveDominoNode('Atlantis', puzzle, 'country').kind).toBe('unknown');
  });
});
