import data from '../../../content/domino/v1/puzzles.json';

export type DominoNode = { id: string; name: string; category: string; categoryLabel: string };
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
