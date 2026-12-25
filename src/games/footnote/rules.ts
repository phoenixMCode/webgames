import data from '../../../content/footnote/v1/puzzles.json';

export type FootnoteClue = { name: string; detail: string; fact: string; source: string };
export type FootnoteConnection = { aliases: string[]; explanation: string };
export type FootnotePuzzle = { id: string; date: string; title: string; clues: FootnoteClue[]; connections: FootnoteConnection[]; hint: string };
export const footnotePuzzles = data.puzzles as FootnotePuzzle[];

export function normalizeConnection(value: string): string {
  return value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase().replace(/[^\p{Letter}\p{Number}]+/gu, ' ').trim().replace(/\s+/g, ' ');
}

export function footnotePuzzleForDate(date: string): FootnotePuzzle {
  const first = Date.parse(`${footnotePuzzles[0].date}T00:00:00Z`);
  const target = Date.parse(`${date}T00:00:00Z`);
  const dayIndex = Math.floor((target - first) / 86_400_000);
  return footnotePuzzles[((dayIndex % footnotePuzzles.length) + footnotePuzzles.length) % footnotePuzzles.length];
}

export function isAcceptedConnection(guess: string, puzzle: FootnotePuzzle): boolean {
  return Boolean(connectionForGuess(guess, puzzle));
}

export function connectionForGuess(guess: string, puzzle: FootnotePuzzle): FootnoteConnection | undefined {
  const normalized = normalizeConnection(guess);
  return normalized ? puzzle.connections.find((connection) => connection.aliases.some((alias) => normalizeConnection(alias) === normalized)) : undefined;
}
