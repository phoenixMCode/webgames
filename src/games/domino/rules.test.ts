import { describe, expect, it } from 'vitest';
import { dominoPuzzleForDate, dominoPuzzles, evaluateDominoRoute, resolveDominoNode } from './rules';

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

  it('requires four unique stops and a sourced link between every neighbor', () => {
    const puzzle = dominoPuzzleForDate('2026-12-25');
    expect(evaluateDominoRoute(['inner-planets'], puzzle, false).kind).toBe('incomplete');
    expect(evaluateDominoRoute(['inner-planets', 'venus', 'venus', 'sun'], puzzle, false).kind).toBe('duplicate');
    expect(evaluateDominoRoute(['moon', 'voyager-2', 'jupiter', 'inner-planets'], puzzle, false).kind).toBe('broken-link');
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
    const usRoute = dominoPuzzleForDate('2026-12-27');
    for (const alias of ['USA', 'US', 'U.S.', 'U.S.A.', 'United States of America']) {
      expect(resolveDominoNode(alias, usRoute, 'country')).toMatchObject({ kind: 'matched', node: { id: 'united-states' } });
    }
    expect(resolveDominoNode('Atlantis', puzzle, 'country').kind).toBe('unknown');
  });
});
