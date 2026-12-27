import data from '../../../content/footnote/v1/puzzles.json';
import jan03To09Data from '../../../content/footnote/v1/puzzles-jan03-09.json';

export type FootnoteClue = { name: string; detail: string; fact: string; source: string };
export type FootnoteConnection = { aliases: string[]; explanation: string; special?: boolean; tier?: import('../../lib/rarity').RarityTier; sources?: string[] };
export type FootnotePuzzle = { id: string; date: string; title: string; clues: FootnoteClue[]; connections: FootnoteConnection[]; hint: string };
const legacyPuzzles = data.puzzles as FootnotePuzzle[];
// Keep claim-level citations exactly as authored; clue references are not
// silently treated as evidence for every shared connection.
const jan03To09Puzzles = jan03To09Data.puzzles as FootnotePuzzle[];
export const footnotePuzzles = [...legacyPuzzles, ...jan03To09Puzzles];
const legacyPuzzleBankSize = 19;

export function normalizeConnection(value: string): string {
  return value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase().replace(/[^\p{Letter}\p{Number}]+/gu, ' ').trim().replace(/\s+/g, ' ');
}

export function footnotePuzzleForDate(date: string): FootnotePuzzle {
  const first = Date.parse(`${footnotePuzzles[0].date}T00:00:00Z`);
  const target = Date.parse(`${date}T00:00:00Z`);
  const dayIndex = Math.floor((target - first) / 86_400_000);
  return footnotePuzzles[((dayIndex % legacyPuzzleBankSize) + legacyPuzzleBankSize) % legacyPuzzleBankSize];
}

export function footnotePromptsForDate(date: string): FootnotePuzzle[] {
  // Keep the original sliding window for every historical date, including
  // dates before launch. The new non-overlapping rotation begins Dec 27.
  if (date <= '2026-12-26') {
    const first = Date.parse(`${footnotePuzzles[0].date}T00:00:00Z`);
    const dayIndex = Math.floor((Date.parse(`${date}T00:00:00Z`) - first) / 86_400_000);
    return [0, 1, 2].map((offset) => {
      const index = ((dayIndex + offset) % legacyPuzzleBankSize + legacyPuzzleBankSize) % legacyPuzzleBankSize;
      return footnotePuzzles[index];
    });
  }

  const futureIds = [
    'team-ball-sports', 'world-heritage', 'plant-drinks',
    'city-metros', 'pollinators', 'egg-layers',
    'net-games', 'three-rivers', 'disney-animation',
    'wheeled-transport', 'maps-and-navigation', 'eating-utensils',
    'solar-neighbors', 'world-museums', 'net-sports',
    'cephalopods', 'citrus-fruit', 'inner-planets',
    'fox-family', 'panthera-cats', 'flightless-birds',
    'farther-than-mars', 'names-in-science', 'citrus-cousins',
    'stone-and-sun', 'worlds-on-page', 'bowed-together',
    'high-points', 'three-observatories', 'stories-in-motion',
    'capital-waterways', 'game-icons', 'lunar-missions',
    'seasonal-journeys', 'three-volcanoes', 'cut-through',
    'river-mouths', 'board-moves', 'coffee-methods',
    'stage-favorites', 'weather-readings', 'drylands',
  ];
  const firstFuture = Date.parse('2026-12-27T00:00:00Z');
  const target = Date.parse(`${date}T00:00:00Z`);
  const day = Math.floor((target - firstFuture) / 86_400_000);
  const start = ((day * 3) % futureIds.length + futureIds.length) % futureIds.length;
  return [0, 1, 2].map((offset) => {
    const id = futureIds[(start + offset) % futureIds.length];
    const puzzle = footnotePuzzles.find((candidate) => candidate.id === id);
    if (!puzzle) throw new Error(`Footnote schedule references missing puzzle: ${id}`);
    return puzzle;
  });
}

export function isAcceptedConnection(guess: string, puzzle: FootnotePuzzle): boolean {
  return Boolean(connectionForGuess(guess, puzzle));
}

function differsByOneTypo(left: string, right: string): boolean {
  if (left === right || Math.abs(left.length - right.length) > 1 || Math.max(left.length, right.length) < 5 || Math.min(left.length, right.length) < 4) return false;
  if (left.length === right.length) {
    const differences = [...left].flatMap((character, index) => character === right[index] ? [] : [index]);
    if (differences.length === 1) return Math.min(left.length, right.length) >= 8;
    if (differences.length !== 2 || differences[1] !== differences[0] + 1) return false;
    const first = differences[0];
    return left[first] === right[first + 1] && left[first + 1] === right[first];
  }

  const longer = left.length > right.length ? left : right;
  const shorter = left.length > right.length ? right : left;
  // Short words have many legitimate one-edit neighbors (pants/plants,
  // ports/sports). Only tolerate an accidental repeated key in this branch.
  if (shorter.length < 8) {
    return [...longer].some((character, index) =>
      (character === longer[index - 1] || character === longer[index + 1]) &&
      longer.slice(0, index) + longer.slice(index + 1) === shorter);
  }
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

  const aliases = puzzle.connections.map((connection) => ({ connection, values: connection.aliases.map(normalizeConnection) }));
  const exact = aliases.filter(({ values }) => values.includes(normalized)).map(({ connection }) => connection);
  if (exact.length) return exact.length === 1 ? exact[0] : undefined;
  // Authored exact phrases are authoritative, including factual negatives such
  // as “without a telescope”. Keep the guard ahead of all broader matching.
  if (hasExplicitNegation(normalized)) return undefined;

  const candidates = new Set([normalized]);
  const wrappers = /^(?:all of these are|all these are|all three are|they are all|they all are|all of them are|all of these were|all these were|all three were|they were all|they all were|each of them is|each one is|each is|they are each|all of these have|all these have|all three have|they all have|all of them have|each has|they each have)\s+/;
  const stripped = normalized.replace(wrappers, '');
  if (stripped !== normalized) candidates.add(stripped);
  // Accept ordinary sentence starters while preserving the full factual predicate.
  // Exact authored aliases and the negation guard above remain authoritative.
  for (const candidate of [...candidates]) {
    const plain = candidate.replace(/^(?:they re all|they re|all of these|all these|all of them|all three|they all|they|each of them|each one|each|all)\s+/, '').replace(/^(?:are|were|is|was)\s+/, '');
    if (plain && plain !== candidate) candidates.add(plain);
  }
  for (const candidate of [...candidates]) {
    if (/^(?:the|a|an)\s+/.test(candidate)) candidates.add(candidate.replace(/^(?:the|a|an)\s+/, ''));
  }
  for (const candidate of [...candidates]) {
    for (const plural of safeNumberVariants(candidate)) candidates.add(plural);
  }

  const normalizedMatches = aliases.filter(({ values }) => values.some((alias) => candidates.has(alias))).map(({ connection }) => connection);
  if (normalizedMatches.length) return uniqueConnection(normalizedMatches);

  const typoMatches = aliases.filter(({ values }) => values.some((alias) => [...candidates].some((candidate) => safelyMatchesAlias(candidate, alias)))).map(({ connection }) => connection);
  return uniqueConnection(typoMatches);
}

function uniqueConnection(matches: FootnoteConnection[]): FootnoteConnection | undefined {
  return new Set(matches).size === 1 ? matches[0] : undefined;
}

function hasExplicitNegation(value: string): boolean {
  return /\b(?:not|never|without|except|isnt|arent|wasnt|werent|dont|doesnt|didnt|no|isn t|aren t|wasn t|weren t|don t|doesn t|didn t)\b/.test(value);
}

function safeNumberVariants(value: string): string[] {
  const words = value.split(' ');
  const last = words.at(-1) ?? '';
  if (!last || last.length < 4) return [];
  const variants: string[] = [];
  const add = (word: string) => variants.push([...words.slice(0, -1), word].join(' '));
  if (last.endsWith('ies') && last.length > 4) add(`${last.slice(0, -3)}y`);
  else if (last.endsWith('es') && last.length > 5) add(last.slice(0, -2));
  else if (last.endsWith('s') && !last.endsWith('ss') && last.length > 4) add(last.slice(0, -1));
  if (/(?:s|x|z|ch|sh)$/.test(last)) add(`${last}es`);
  else if (last.endsWith('y') && !/[aeiou]y$/.test(last)) add(`${last.slice(0, -1)}ies`);
  else add(`${last}s`);
  return variants;
}
