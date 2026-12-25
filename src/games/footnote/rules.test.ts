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
    expect(connectionForGuess('planetary rings', puzzle)?.explanation).toContain('ring systems');
    expect(connectionForGuess('giant planets', puzzle)?.explanation).toContain('gas giants');
  });

  it('rotates the sourced sample puzzle bank daily', () => {
    expect(footnotePuzzleForDate('2026-12-25').id).not.toBe(footnotePuzzleForDate('2026-12-26').id);
    expect(footnotePuzzleForDate('2026-12-28').id).toBe(footnotePuzzleForDate('2026-12-25').id);
  });
});
