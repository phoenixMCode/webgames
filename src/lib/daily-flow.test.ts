import { describe, expect, it } from 'vitest';
import { advanceDailyFlow, beginDailyFlow, emptyDailyFlow, lockDailyRound, migrateDailyFlow, showDailyPrompt } from './daily-flow';

describe('three-question daily flow', () => {
  it('starts once, locks a round once, shows feedback, and advances with a fresh deadline', () => {
    const countdown = beginDailyFlow(emptyDailyFlow(), 10_000);
    expect(countdown).toEqual({ phase: 'countdown', roundIndex: 0, countdownUntil: 13_000 });
    expect(beginDailyFlow(countdown, 50_000)).toBe(countdown);
    expect(showDailyPrompt(countdown, 12_999)).toBe(countdown);
    const started = showDailyPrompt(countdown, 13_000);
    expect(started).toEqual({ phase: 'running', roundIndex: 0, deadlineAt: 73_000 });
    const feedback = lockDailyRound(started, 20_000);
    expect(feedback).toEqual({ phase: 'feedback', roundIndex: 0, revealAt: 20_350, transitionUntil: 22_050 });
    expect(lockDailyRound(feedback, 20_100)).toBe(feedback);
    expect(advanceDailyFlow(feedback, 22_049)).toBe(feedback);
    expect(advanceDailyFlow(feedback, 22_050)).toEqual({ phase: 'countdown', roundIndex: 1, countdownUntil: 25_050 });
  });

  it('finishes after the third saved feedback transition', () => {
    const third = { phase: 'feedback' as const, roundIndex: 2, transitionUntil: 5_000 };
    expect(advanceDailyFlow(third, 5_000)).toEqual({ phase: 'complete', roundIndex: 2 });
  });

  it('persists the countdown and starts the sixty-second clock only when its prompt becomes visible', () => {
    const countdown = beginDailyFlow(emptyDailyFlow(), 50_000);
    expect(countdown.deadlineAt).toBeUndefined();
    expect(showDailyPrompt(countdown, 52_900)).toBe(countdown);
    expect(showDailyPrompt(countdown, 53_000)).toEqual({ phase: 'running', roundIndex: 0, deadlineAt: 113_000 });
  });

  it('migrates old submitted results and keeps an existing active deadline', () => {
    expect(migrateDailyFlow([true, false, false], [undefined, 32_000, undefined], 20_000)).toEqual({ phase: 'running', roundIndex: 1, deadlineAt: 32_000 });
    expect(migrateDailyFlow([true, true, true], [], 20_000)).toEqual({ phase: 'complete', roundIndex: 2 });
    expect(migrateDailyFlow([false, false, false], [], 20_000)).toEqual({ phase: 'ready', roundIndex: 0 });
  });
});
