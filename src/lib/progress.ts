import type { Puzzle, PuzzleProgress, SavedProgress } from '../types';

const STORAGE_KEY = 'daily-puzzle-hub.collector.v1';

export const emptyPuzzleProgress = (): PuzzleProgress => ({
  attempts: 0,
  solved: false,
  submittedSets: [],
  solutionIds: [],
  lastMissingAttributeIds: [],
});

export function loadProgress(): SavedProgress {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { version: 1, puzzles: {} };
    const parsed = JSON.parse(raw) as SavedProgress;
    if (parsed.version !== 1 || !parsed.puzzles || typeof parsed.puzzles !== 'object') {
      return { version: 1, puzzles: {} };
    }
    return parsed;
  } catch {
    return { version: 1, puzzles: {} };
  }
}

export function saveProgress(progress: SavedProgress): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // The round remains playable when storage is unavailable or full.
  }
}

export function getPuzzleProgress(progress: SavedProgress, puzzleId: string): PuzzleProgress {
  return progress.puzzles[puzzleId] ?? emptyPuzzleProgress();
}

export function utcDateToday(): string {
  return new Date().toISOString().slice(0, 10);
}

export function consecutiveSolvedDays(progress: SavedProgress, puzzles: Puzzle[], date: string): number {
  const completedByDate = new Map(puzzles.map((puzzle) => [puzzle.date, progress.puzzles[puzzle.id]?.solved ?? false]));
  const cursor = new Date(`${date}T00:00:00.000Z`);
  if (!completedByDate.get(date)) cursor.setUTCDate(cursor.getUTCDate() - 1);

  let streak = 0;
  while (true) {
    const day = cursor.toISOString().slice(0, 10);
    if (!completedByDate.get(day)) break;
    streak += 1;
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }
  return streak;
}
