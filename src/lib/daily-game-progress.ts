export type DailyGameProgress<T> = Record<string, T>;

export function loadDailyGameProgress<T>(key: string): DailyGameProgress<T> {
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? '{}') as unknown;
    return value && typeof value === 'object' && !Array.isArray(value) ? value as DailyGameProgress<T> : {};
  } catch { return {}; }
}

export function saveDailyGameProgress<T>(key: string, progress: DailyGameProgress<T>): void {
  try { localStorage.setItem(key, JSON.stringify(progress)); } catch { /* storage may be disabled */ }
}

export function dailyGameStreak<T>(progress: DailyGameProgress<T>, today: string, complete: (entry: T) => boolean): number {
  const cursor = new Date(`${today}T00:00:00Z`);
  if (!progress[today] || !complete(progress[today])) cursor.setUTCDate(cursor.getUTCDate() - 1);
  let streak = 0;
  while (progress[cursor.toISOString().slice(0, 10)] && complete(progress[cursor.toISOString().slice(0, 10)])) {
    streak += 1;
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }
  return streak;
}
