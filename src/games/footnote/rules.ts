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

function differsByOneTypo(left: string, right: string): boolean {
  if (left === right || Math.abs(left.length - right.length) > 1 || Math.max(left.length, right.length) < 5 || Math.min(left.length, right.length) < 4) return false;
  if (left.length === right.length) {
    const differences = [...left].flatMap((character, index) => character === right[index] ? [] : [index]);
    if (differences.length === 1) return true;
    if (differences.length !== 2 || differences[1] !== differences[0] + 1) return false;
    const first = differences[0];
    return left[first] === right[first + 1] && left[first + 1] === right[first];
  }

  const longer = left.length > right.length ? left : right;
  const shorter = left.length > right.length ? right : left;
  let longIndex = 0;
  let shortIndex = 0;
  let skipped = false;
  while (longIndex < longer.length && shortIndex < shorter.length) {
    if (longer[longIndex] === shorter[shortIndex]) {
      longIndex += 1;
      shortIndex += 1;
    } else if (skipped) return false;
    else {
      skipped = true;
      longIndex += 1;
    }
  }
  return true;
}

function safelyMatchesAlias(guess: string, alias: string): boolean {
  if (guess === alias) return true;
  const guessWords = guess.split(' ');
  const aliasWords = alias.split(' ');
  if (guessWords.length !== aliasWords.length) return false;
  let typoCount = 0;
  for (let index = 0; index < guessWords.length; index += 1) {
    if (guessWords[index] === aliasWords[index]) continue;
    if (!differsByOneTypo(guessWords[index], aliasWords[index]) || ++typoCount > 1) return false;
  }
  return typoCount === 1;
}

export function connectionForGuess(guess: string, puzzle: FootnotePuzzle): FootnoteConnection | undefined {
  const normalized = normalizeConnection(guess);
  if (!normalized) return undefined;
  const matches = puzzle.connections.filter((connection) => connection.aliases.some((alias) => safelyMatchesAlias(normalized, normalizeConnection(alias))));
  return matches.length === 1 ? matches[0] : undefined;
}

export function canonicalizeConnectionInput(guess: string, puzzle: FootnotePuzzle): string | undefined {
  const cleaned = guess.trim().replace(/\s+/g, ' ');
  const normalized = normalizeConnection(cleaned);
  if (!normalized) return undefined;
  const connection = connectionForGuess(cleaned, puzzle);
  if (!connection) return undefined;
  if (connection.aliases.some((alias) => normalizeConnection(alias) === normalized)) return cleaned;
  const corrections = [...new Set(connection.aliases
    .filter((alias) => safelyMatchesAlias(normalized, normalizeConnection(alias)))
    .map((alias) => normalizeConnection(alias)))];
  return corrections.length === 1 ? connection.aliases.find((alias) => normalizeConnection(alias) === corrections[0]) : undefined;
}
