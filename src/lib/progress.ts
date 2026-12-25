import type { DailyProgress, RoundProgress } from '../types';

const STORAGE_KEY = 'daily-puzzle-hub.collector.v2';

export const emptyRoundProgress = (): RoundProgress => ({
  attempts: 0,
  solved: false,
  triedSets: [],
  answerIds: [],
  matchedTraitIds: [],
  missingTraitIds: [],
});

export function loadProgress(): DailyProgress {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as DailyProgress | null;
    if (parsed?.version === 2 && parsed.days && typeof parsed.days === 'object') return parsed;
  } catch { /* start a fresh local cabinet */ }
  return { version: 2, days: {} };
}

export function saveProgress(progress: DailyProgress): void {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(progress)); } catch { /* storage can be unavailable */ }
}

export function getRoundProgress(progress: DailyProgress, date: string, roundId: string): RoundProgress {
  return progress.days[date]?.[roundId] ?? emptyRoundProgress();
}

export function updateRoundProgress(progress: DailyProgress, date: string, roundId: string, round: RoundProgress): DailyProgress {
  return { ...progress, days: { ...progress.days, [date]: { ...progress.days[date], [roundId]: round } } };
}

export function utcDateToday(now = new Date()): string { return now.toISOString().slice(0, 10); }

export function consecutiveSolvedDays(progress: DailyProgress, date: string): number {
  const complete = (day: string) => {
    const rounds = progress.days[day];
    return Boolean(rounds && datesForDay(rounds));
  };
  const cursor = new Date(`${date}T00:00:00.000Z`);
  if (!complete(date)) cursor.setUTCDate(cursor.getUTCDate() - 1);
  let streak = 0;
  while (complete(cursor.toISOString().slice(0, 10))) {
    streak += 1;
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }
  return streak;
}

function datesForDay(rounds: Record<string, RoundProgress>): boolean {
  const values = Object.values(rounds);
  return values.length === 3 && values.filter((round) => round.solved).length === 3;
}
