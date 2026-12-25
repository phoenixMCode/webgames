import { describe, expect, it } from 'vitest';
import { dominoPuzzleForDate, dominoPuzzles, evaluateDominoRoute, searchDominoNodes } from './rules';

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

  it('requires four unique stops and a sourced link between every neighbor', () => {
    const puzzle = dominoPuzzleForDate('2026-12-25');
    expect(evaluateDominoRoute(['inner-planets'], puzzle, false).kind).toBe('incomplete');
    expect(evaluateDominoRoute(['inner-planets', 'venus', 'venus', 'sun'], puzzle, false).kind).toBe('duplicate');
    expect(evaluateDominoRoute(['moon', 'voyager-2', 'jupiter', 'inner-planets'], puzzle, false).kind).toBe('broken-link');
  });

  it('rotates the curated puzzle bank by UTC day', () => {
    expect(dominoPuzzleForDate('2026-12-25').id).not.toBe(dominoPuzzleForDate('2026-12-26').id);
    expect(dominoPuzzleForDate('2027-01-09').id).toBe(dominoPuzzleForDate('2026-12-25').id);
  });

  it('keeps every upcoming general-knowledge route sourced and solvable', () => {
    for (const puzzle of dominoPuzzles.slice(1)) {
      expect(puzzle.title).toMatch(/landmark/i);
      for (const solution of puzzle.solutions) {
        expect(evaluateDominoRoute(solution, puzzle, false)).toMatchObject({ kind: 'scored', score: 5 });
      }
    }
  });

  it('suggests only typed matches, including aliases, accents, and one-letter spelling errors', () => {
    const puzzle = dominoPuzzleForDate('2026-12-26');
    expect(searchDominoNodes('pari', puzzle).map((node) => node.id)).toContain('paris');
    expect(searchDominoNodes('Éarth', puzzle).map((node) => node.id)).toContain('earth');
    expect(searchDominoNodes('Frnce', puzzle).map((node) => node.id)).toContain('france');
    expect(searchDominoNodes('USA', dominoPuzzleForDate('2026-12-27')).map((node) => node.id)).toContain('united-states');
    expect(searchDominoNodes('', puzzle)).toEqual([]);
    expect(searchDominoNodes('pari', puzzle, ['paris']).some((node) => node.id === 'paris')).toBe(false);
  });
});
