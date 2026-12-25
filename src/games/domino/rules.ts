import data from '../../../content/domino/v1/puzzles.json';

export type DominoNode = { id: string; name: string; aliases?: string[]; category: string; categoryLabel: string };
export type DominoLink = { a: string; b: string; relation: string; source: string };
export type DominoPuzzle = { id: string; date: string; title: string; startId: string; endId: string; poolIds: string[]; requiredCategories: string[]; solutions: string[][] };
export const dominoNodes = data.nodes as DominoNode[];
export const dominoLinks = data.links as DominoLink[];
export const dominoPuzzles = data.puzzles as DominoPuzzle[];

export function dominoPuzzleForDate(date: string): DominoPuzzle {
  const first = Date.parse(`${dominoPuzzles[0].date}T00:00:00Z`);
  const target = Date.parse(`${date}T00:00:00Z`);
  const dayIndex = Math.floor((target - first) / 86_400_000);
  return dominoPuzzles[((dayIndex % dominoPuzzles.length) + dominoPuzzles.length) % dominoPuzzles.length];
}

export function dominoNode(id: string): DominoNode | undefined { return dominoNodes.find((node) => node.id === id); }

function normalizeAnswer(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function editDistanceAtMostOne(left: string, right: string): boolean {
  if (left === right) return true;
  if (Math.abs(left.length - right.length) > 1) return false;
  let i = 0;
  let j = 0;
  let edits = 0;
  while (i < left.length && j < right.length) {
    if (left[i] === right[j]) { i += 1; j += 1; continue; }
    edits += 1;
    if (edits > 1) return false;
    if (left.length > right.length) i += 1;
    else if (right.length > left.length) j += 1;
    else { i += 1; j += 1; }
  }
  return edits + Number(i < left.length || j < right.length) <= 1;
}

/** Returns only entries in this day's curated bank that match what the player typed. */
export function searchDominoNodes(query: string, puzzle: DominoPuzzle, excludedIds: string[] = []): DominoNode[] {
  const normalized = normalizeAnswer(query);
  if (!normalized) return [];
  const words = normalized.split(' ');
  const matches = puzzle.poolIds.flatMap((id) => {
    const node = dominoNode(id);
    if (!node || excludedIds.includes(id)) return [];
    const names = [node.name, ...(node.aliases ?? [])].map(normalizeAnswer);
    const rank = names.reduce((best, name) => {
      if (name === normalized) return Math.min(best, 0);
      if (name.startsWith(normalized) || name.split(' ').some((word) => word.startsWith(normalized))) return Math.min(best, 1);
      if (name.includes(normalized)) return Math.min(best, 2);
      const nameWords = name.split(' ');
      if (words.some((queryWord) => nameWords.some((nameWord) => queryWord.length >= 4 && nameWord.length >= 4 && editDistanceAtMostOne(queryWord, nameWord)))) return Math.min(best, 3);
      return best;
    }, 4);
    return rank < 4 ? [{ node, rank }] : [];
  });
  return matches.sort((a, b) => a.rank - b.rank || a.node.name.localeCompare(b.node.name)).map(({ node }) => node);
}

export function dominoLink(a: string, b: string, puzzle: DominoPuzzle): DominoLink | undefined {
  if (![puzzle.startId, puzzle.endId, ...puzzle.poolIds].includes(a) || ![puzzle.startId, puzzle.endId, ...puzzle.poolIds].includes(b)) return undefined;
  return dominoLinks.find((link) => (link.a === a && link.b === b) || (link.a === b && link.b === a));
}

export type DominoEvaluation =
  | { kind: 'incomplete' }
  | { kind: 'duplicate' }
  | { kind: 'broken-link'; brokenAt: number; links: DominoLink[] }
  | { kind: 'missing-categories'; missingCategories: string[]; links: DominoLink[] }
  | { kind: 'scored'; score: 4 | 5; links: DominoLink[]; missingCategories: string[] };

export function evaluateDominoRoute(routeIds: string[], puzzle: DominoPuzzle, wildcardUsed: boolean): DominoEvaluation {
  if (routeIds.length !== 4) return { kind: 'incomplete' };
  const fullRoute = [puzzle.startId, ...routeIds, puzzle.endId];
  if (new Set(fullRoute).size !== fullRoute.length) return { kind: 'duplicate' };
  const links: DominoLink[] = [];
  for (let index = 0; index < fullRoute.length - 1; index += 1) {
    const link = dominoLink(fullRoute[index], fullRoute[index + 1], puzzle);
    if (!link) return { kind: 'broken-link', brokenAt: index, links };
    links.push(link);
  }
  const categories = new Set(routeIds.map((id) => dominoNode(id)?.category).filter(Boolean));
  const missingCategories = puzzle.requiredCategories.filter((category) => !categories.has(category));
  if (missingCategories.length > (wildcardUsed ? 1 : 0)) return { kind: 'missing-categories', missingCategories, links };
  return { kind: 'scored', score: missingCategories.length ? 4 : 5, links, missingCategories };
}
