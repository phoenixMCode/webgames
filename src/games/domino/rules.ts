import data from '../../../content/domino/v1/puzzles.json';
import { rarityForOptionCount, scoreWithTier, type TieredAward } from '../../lib/rarity';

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

export type DominoNodeResolution = { kind: 'matched'; node: DominoNode } | { kind: 'unknown' } | { kind: 'ambiguous' };

export function resolveDominoNode(input: string, puzzle: DominoPuzzle, categoryLabel?: string, excludedIds: string[] = []): DominoNodeResolution {
  const normalized = normalizeAnswer(input);
  if (!normalized) return { kind: 'unknown' };
  const candidates = puzzle.poolIds.flatMap((id) => {
    const node = dominoNode(id);
    if (!node || excludedIds.includes(id)) return [];
    return [node];
  });
  const namesFor = (node: DominoNode) => [node.name, ...(node.aliases ?? [])].map(normalizeAnswer);
  const choose = (matches: DominoNode[]): DominoNodeResolution => {
    if (matches.length === 1) return { kind: 'matched', node: matches[0] };
    const hinted = categoryLabel ? matches.filter((node) => node.categoryLabel === categoryLabel) : [];
    return hinted.length === 1 ? { kind: 'matched', node: hinted[0] } : matches.length ? { kind: 'ambiguous' } : { kind: 'unknown' };
  };
  const exact = candidates.filter((node) => namesFor(node).includes(normalized));
  if (exact.length) return choose(exact);
  if (normalized.length < 4) return { kind: 'unknown' };
  const fuzzy = candidates.filter((node) => namesFor(node).some((name) => name.length >= 4 && editDistanceAtMostOne(name, normalized)));
  return choose(fuzzy);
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

const routeCountCache = new Map<string, number>();
export function countValidDominoRoutes(puzzle: DominoPuzzle, limit = 20): number {
  const cached = routeCountCache.get(puzzle.id);
  if (cached !== undefined) return cached;
  let count = 0;
  const route: string[] = [];
  const visit = (lastId: string, used: Set<string>) => {
    if (count >= limit) return;
    if (route.length === 4) {
      if (dominoLink(lastId, puzzle.endId, puzzle) && evaluateDominoRoute(route, puzzle, true).kind === 'scored') count += 1;
      return;
    }
    for (const id of puzzle.poolIds) {
      if (used.has(id) || !dominoLink(lastId, id, puzzle)) continue;
      route.push(id);
      used.add(id);
      visit(id, used);
      used.delete(id);
      route.pop();
      if (count >= limit) break;
    }
  };
  visit(puzzle.startId, new Set([puzzle.startId, puzzle.endId]));
  routeCountCache.set(puzzle.id, count);
  return count;
}

export function rewardDominoRoute(routeIds: string[], puzzle: DominoPuzzle, baseScore: number): TieredAward {
  if (baseScore <= 0 || evaluateDominoRoute(routeIds, puzzle, true).kind !== 'scored') return scoreWithTier(0, 'common');
  const routeKey = routeIds.join('|');
  const curated = puzzle.solutions.some((solution) => solution.join('|') === routeKey);
  const tier = !curated ? 'special' : rarityForOptionCount(countValidDominoRoutes(puzzle));
  return scoreWithTier(baseScore, tier);
}
