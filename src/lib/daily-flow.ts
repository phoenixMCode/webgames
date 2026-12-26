import { useEffect, useState } from 'react';

export type DailyFlowPhase = 'ready' | 'countdown' | 'running' | 'feedback' | 'complete';
export type DailyFlow = {
  phase: DailyFlowPhase;
  roundIndex: number;
  countdownUntil?: number;
  deadlineAt?: number;
  revealAt?: number;
  transitionUntil?: number;
};
export type DailyFlowStore = Record<string, DailyFlow>;

export const emptyDailyFlow = (): DailyFlow => ({ phase: 'ready', roundIndex: 0 });
const anticipationMs = 350;
const feedbackMs = 2050;
const questionMs = 60_000;
export const startCountdownMs = 3000;

export function loadDailyFlow(key: string): DailyFlowStore {
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? '{}') as unknown;
    return value && typeof value === 'object' && !Array.isArray(value) ? value as DailyFlowStore : {};
  } catch { return {}; }
}

function firstOpenIndex(submitted: boolean[], deadlines: (number | undefined)[]): number {
  const timedIndex = deadlines.findIndex((deadline, index) => !submitted[index] && deadline !== undefined);
  if (timedIndex >= 0) return timedIndex;
  const firstOpen = submitted.findIndex((value) => !value);
  if (firstOpen >= 0) return firstOpen;
  return Math.max(0, submitted.length - 1);
}

export function migrateDailyFlow(submitted: boolean[], deadlines: (number | undefined)[], now: number): DailyFlow {
  const index = firstOpenIndex(submitted, deadlines);
  if (submitted.length > 0 && submitted.every(Boolean)) return { phase: 'complete', roundIndex: submitted.length - 1 };
  const carriedDeadline = deadlines[index];
  const hasPriorProgress = submitted.some(Boolean) || deadlines.some((value) => value !== undefined);
  return hasPriorProgress
    ? { phase: 'running', roundIndex: index, deadlineAt: carriedDeadline ?? now + questionMs }
    : emptyDailyFlow();
}

export function beginDailyFlow(flow: DailyFlow, now: number): DailyFlow {
  return flow.phase === 'ready' ? { phase: 'countdown', roundIndex: 0, countdownUntil: now + startCountdownMs } : flow;
}

export function showDailyPrompt(flow: DailyFlow, now: number): DailyFlow {
  return flow.phase === 'countdown' && (flow.countdownUntil ?? Infinity) <= now
    ? { phase: 'running', roundIndex: flow.roundIndex, deadlineAt: now + questionMs }
    : flow;
}

export function lockDailyRound(flow: DailyFlow, now: number): DailyFlow {
  return flow.phase === 'running' ? { phase: 'feedback', roundIndex: flow.roundIndex, revealAt: now + anticipationMs, transitionUntil: now + feedbackMs } : flow;
}

export function advanceDailyFlow(flow: DailyFlow, now: number): DailyFlow {
  if (flow.phase !== 'feedback' || (flow.transitionUntil ?? Infinity) > now) return flow;
  if (flow.roundIndex >= 2) return { phase: 'complete', roundIndex: 2 };
  return { phase: 'countdown', roundIndex: flow.roundIndex + 1, countdownUntil: now + startCountdownMs };
}

export function saveDailyFlow(key: string, store: DailyFlowStore): void {
  try { localStorage.setItem(key, JSON.stringify(store)); } catch { /* progress remains usable for this visit */ }
}

export function useDailyFlow(key: string, date: string, submitted: boolean[], deadlines: (number | undefined)[]) {
  const [store, setStore] = useState(() => {
    const loaded = loadDailyFlow(key);
    if (!loaded[date]) loaded[date] = migrateDailyFlow(submitted, deadlines, Date.now());
    return loaded;
  });
  const existing = store[date];
  const flow = existing ?? emptyDailyFlow();

  useEffect(() => {
    saveDailyFlow(key, store);
  }, [key, store]);

  useEffect(() => {
    if (flow.phase !== 'feedback' && flow.phase !== 'countdown') return;
    const until = flow.phase === 'feedback' ? flow.transitionUntil : flow.countdownUntil;
    const timer = window.setTimeout(() => {
      setStore((current) => {
        const existing = current[date] ?? flow;
        const next = existing.phase === 'feedback' ? advanceDailyFlow(existing, Date.now()) : showDailyPrompt(existing, Date.now());
        return { ...current, [date]: next };
      });
    }, Math.max(0, (until ?? Date.now()) - Date.now()));
    return () => window.clearTimeout(timer);
  }, [date, flow]);

  function update(next: (current: DailyFlow) => DailyFlow) {
    setStore((current) => ({ ...current, [date]: next(current[date] ?? flow) }));
  }

  return {
    flow,
    start: () => update((current) => beginDailyFlow(current, Date.now())),
    lock: () => update((current) => lockDailyRound(current, Date.now())),
  };
}
