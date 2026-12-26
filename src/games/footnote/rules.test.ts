import { describe, expect, it } from 'vitest';
import { connectionForGuess, footnotePromptsForDate, footnotePuzzleForDate, footnotePuzzles, isAcceptedConnection, normalizeConnection } from './rules';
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
    expect(puzzle.connections).toHaveLength(2);
    const answer = connectionForGuess('all had metro railways by 1904', puzzle);
    expect(answer?.special).toBe(true);
    expect(answer?.sources).toHaveLength(3);
  });

  it('gives every future Footnote prompt distinct sourced connections', () => {
    for (const puzzle of footnotePuzzles.filter((candidate) => candidate.date > '2026-12-26')) {
      expect(new Set(puzzle.connections.map((connection) => normalizeConnection(connection.explanation))).size).toBeGreaterThanOrEqual(2);
      expect(puzzle.connections.every((connection) => (connection.sources?.length ?? 0) >= 3)).toBe(true);
      expect(puzzle.connections.every((connection) => connection.sources?.every((source) => source.startsWith('https://')))).toBe(true);
    }
  });

  it('provides three genuinely different supported connections on the expanded upcoming prompts', () => {
    for (const date of ['2026-12-27','2026-12-29','2027-01-04']) {
      const puzzle = footnotePuzzleForDate(date);
      expect(puzzle.connections, date).toHaveLength(3);
      expect(new Set(puzzle.connections.map((connection) => normalizeConnection(connection.explanation))).size).toBe(3);
      expect(puzzle.connections.every((connection) => (connection.sources?.length ?? 0) >= 3)).toBe(true);
    }
    expect(connectionForGuess('mammals', footnotePuzzleForDate('2026-12-27'))).toBeDefined();
    expect(connectionForGuess('each is in the Olympic programme', footnotePuzzleForDate('2026-12-29'))).toBeDefined();
    expect(connectionForGuess('each appears at the Olympic Games', footnotePuzzleForDate('2027-01-04'))).toBeDefined();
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
});
