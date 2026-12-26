import { describe, expect, it } from 'vitest';
import { canonicalizeConnectionInput, connectionForGuess, footnotePuzzleForDate, footnotePuzzles, isAcceptedConnection, normalizeConnection } from './rules';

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
    for (const wording of ['Paris', 'Paris France', 'in Paris', 'all are in Paris', 'they are all in Paris']) {
      expect(isAcceptedConnection(wording, puzzle)).toBe(true);
    }
  });

  it('accepts a small spelling error but rejects negated and clue-only guesses', () => {
    const puzzle = footnotePuzzleForDate('2026-12-26');
    expect(isAcceptedConnection('Pariss', puzzle)).toBe(true);
    expect(isAcceptedConnection('Prais', puzzle)).toBe(true);
    expect(canonicalizeConnectionInput('Pariss', puzzle)).toBe('Paris');
    expect(canonicalizeConnectionInput('  PARIS  ', puzzle)).toBe('PARIS');
    expect(canonicalizeConnectionInput('not Paris', puzzle)).toBeUndefined();
    expect(isAcceptedConnection('not Paris', puzzle)).toBe(false);
    expect(isAcceptedConnection('all are not in Paris', puzzle)).toBe(false);
    expect(isAcceptedConnection('the Eiffel Tower is in Paris', puzzle)).toBe(false);
    expect(isAcceptedConnection('London', puzzle)).toBe(false);
  });

  it('rotates the sourced sample puzzle bank daily', () => {
    expect(footnotePuzzleForDate('2026-12-25').id).not.toBe(footnotePuzzleForDate('2026-12-26').id);
    expect(footnotePuzzleForDate('2027-01-10').id).toBe(footnotePuzzleForDate('2026-12-25').id);
  });

  it('keeps upcoming clue facts sourced and aliases precise', () => {
    for (const puzzle of footnotePuzzles) {
      expect(puzzle.clues).toHaveLength(3);
      expect(puzzle.clues.every((clue) => clue.fact && clue.source.startsWith('https://'))).toBe(true);
      expect(puzzle.connections.every((connection) => connection.aliases.length >= 8)).toBe(true);
      expect(puzzle.connections.every((connection) => connection.aliases.every((alias) => alias.trim() === alias && alias.length > 0))).toBe(true);
      expect(puzzle.connections.every((connection) => connection.aliases.every((alias) => !/\b(?:not|never|except)\b/i.test(alias)))).toBe(true);
    }
  });
});
