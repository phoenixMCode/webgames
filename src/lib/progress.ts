import type { DailyProgress, RoundProgress } from '../types';

const STORAGE_KEY = 'daily-puzzle-hub.collector.v3';
const LEGACY_STORAGE_KEY = 'daily-puzzle-hub.collector.v2';

export const emptyRoundProgress = (): RoundProgress => ({
  submitted: false,
  score: 0,
  answerIds: [],
  matchedTraitIds: [],
  missingTraitIds: [],
});

export function loadProgress(): DailyProgress {
  try {
    const current = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as DailyProgress | null;
    if (current?.version === 3 && current.days && typeof current.days === 'object') return current;
    const old = JSON.parse(localStorage.getItem(LEGACY_STORAGE_KEY) ?? 'null') as {
      version?: number;
      days?: Record<string, Record<string, { attempts?: number; solved?: boolean; answerIds?: string[]; matchedTraitIds?: string[]; missingTraitIds?: string[] }>>;
    } | null;
    if (old?.version === 2 && old.days) {
      const days = Object.fromEntries(Object.entries(old.days).map(([date, rounds]) => [date, Object.fromEntries(Object.entries(rounds).map(([id, value]) => {
        const matchedTraitIds = value.matchedTraitIds ?? [];
        return [id, {
          submitted: (value.attempts ?? 0) > 0,
          score: matchedTraitIds.length,
          answerIds: value.answerIds ?? [],
          matchedTraitIds,
          missingTraitIds: value.missingTraitIds ?? [],
        } satisfies RoundProgress];
      }))]));
      return { version: 3, days };
    }
  } catch { /* start a fresh local cabinet when saved data is invalid */ }
  return { version: 3, days: {} };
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
    return Boolean(rounds && Object.values(rounds).length === 3 && Object.values(rounds).every((round) => round.submitted));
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
