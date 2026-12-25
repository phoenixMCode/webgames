import { describe, expect, it } from 'vitest';
import { connectionForGuess, footnotePuzzleForDate, isAcceptedConnection, normalizeConnection } from './rules';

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
  });

  it('rotates the sourced sample puzzle bank daily', () => {
    expect(footnotePuzzleForDate('2026-12-25').id).not.toBe(footnotePuzzleForDate('2026-12-26').id);
    expect(footnotePuzzleForDate('2027-01-10').id).toBe(footnotePuzzleForDate('2026-12-25').id);
  });

  it('keeps upcoming clue facts sourced and aliases precise', () => {
    for (let index = 1; index < 15; index += 1) {
      const date = new Date(Date.UTC(2026, 11, 25 + index)).toISOString().slice(0, 10);
      const puzzle = footnotePuzzleForDate(date);
      expect(puzzle.clues).toHaveLength(3);
      expect(puzzle.clues.every((clue) => clue.fact && clue.source.startsWith('https://'))).toBe(true);
      expect(puzzle.connections.every((connection) => connection.aliases.length >= 3)).toBe(true);
    }
  });
});
