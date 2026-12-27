import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import App from './App';

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-25T12:00:00.000Z'));
  localStorage.clear();
  localStorage.setItem('daily-puzzle-hub.help.collector.v1', 'seen');
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

function enterAnswers(type: string, answers: string[]) {
  answers.forEach((answer, index) => fireEvent.change(screen.getByRole('textbox', { name: `${type} answer ${index + 1}` }), { target: { value: answer } }));
}
function submit() { fireEvent.click(screen.getByRole('button', { name: /submit and score/i })); }
function start() { fireEvent.click(screen.getByRole('button', { name: /play the daily skyward sprint/i })); act(() => { vi.advanceTimersByTime(3000); }); }
function reveal() { act(() => { vi.advanceTimersByTime(350); }); }
function transition() {
  const stored = JSON.parse(localStorage.getItem('daily-puzzle-hub.collector.flow.v1') ?? '{}')['2026-12-25'];
  act(() => { vi.advanceTimersByTime(Math.max(0, (stored.transitionUntil ?? Date.now()) - Date.now())); });
  const advanced = JSON.parse(localStorage.getItem('daily-puzzle-hub.collector.flow.v1') ?? '{}')['2026-12-25'];
  act(() => { vi.advanceTimersByTime(Math.max(0, (advanced.countdownUntil ?? Date.now()) - Date.now())); });
}
function beginScienceRound() {
  start();
  enterAnswers('country', ['France', 'Germany', 'Austria']);
  submit();
  transition();
}

describe('Collector three-question daily flow', () => {
  it('has one daily start and automatically reveals the next timed question', () => {
    render(<App />);
    expect(document.querySelectorAll('.round-tab')).toHaveLength(0);
    expect(screen.queryAllByRole('textbox')).toHaveLength(0);
    expect(document.querySelector('.question-card')?.textContent).not.toContain('Geography');
    expect(document.querySelector('.question-card')?.textContent).not.toContain('countries');
    expect(document.querySelector('.question-card')?.textContent).not.toContain('Worlds in one system');
    expect(document.querySelector('.round-progress')).toBeNull();
    start();
    expect(screen.getAllByRole('textbox')).toHaveLength(3);
    expect(document.querySelector('.progress-label')?.textContent).toContain('60');
    enterAnswers('country', ['France', 'Germany', 'Austria']);
    submit();
    expect(document.querySelector('.scoring-anticipation')).toBeTruthy();
    expect(document.querySelector('.compact-result')).toBeNull();
    reveal();
    expect(document.querySelector('.compact-result')?.textContent).toContain('ROUND 1 RESULT');
    expect(document.querySelector('.round-score-breakdown')?.textContent).toContain('ROUND TOTAL');
    expect(screen.queryByRole('button', { name: /play the daily skyward sprint/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /next question/i })).toBeNull();
    transition();
    expect(document.querySelector('.category-label')?.textContent).toContain('Science');
    expect(document.querySelector('.progress-label')?.textContent).toContain('ROUND 2 / 3');
    expect(document.querySelector('.progress-label')?.textContent).toContain('60');
  });

  it('validates empty, unknown and duplicate names without consuming the round', () => {
    render(<App />);
    beginScienceRound();
    const flowBeforeInvalid = JSON.parse(localStorage.getItem('daily-puzzle-hub.collector.flow.v1') ?? '{}')['2026-12-25'];
    const earnedBeforeInvalid = document.querySelector('.daily-stats')?.textContent;
    enterAnswers('solar system object', ['Mercury', '', 'Jupiter']);
    submit();
    expect(screen.getByRole('status').textContent).toContain('Fill all three');
    enterAnswers('solar system object', ['Mercury', 'Venus', 'unknown']);
    submit();
    expect(screen.getByText(/Not recognized as a solar system object/)).toBeTruthy();
    enterAnswers('solar system object', ['Mercury', 'Mercury', 'Jupiter']);
    submit();
    expect(screen.getByRole('status').textContent).toContain('must be different');
    expect(document.querySelector('.daily-stats')?.textContent).toBe(earnedBeforeInvalid);
    const flowAfterInvalid = JSON.parse(localStorage.getItem('daily-puzzle-hub.collector.flow.v1') ?? '{}')['2026-12-25'];
    expect(flowAfterInvalid.phase).toBe('running');
    expect(flowAfterInvalid.deadlineAt).toBe(flowBeforeInvalid.deadlineAt);
    expect(JSON.parse(localStorage.getItem('daily-puzzle-hub.collector.v3') ?? '{}').days['2026-12-25']['sci-01']?.submitted).not.toBe(true);
    expect(screen.getByRole('button', { name: /submit and score/i }).hasAttribute('disabled')).toBe(false);
  });

  it('scores repeated trait hits across distinct answers and advances after the round total reveal', () => {
    render(<App />);
    beginScienceRound();
    enterAnswers('solar system object', ['Mercury', 'Venus', 'Earth']);
    submit();
    expect(document.querySelector('.scoring-anticipation')).toBeTruthy();
    reveal();
    expect(document.querySelector('.compact-result')?.textContent).toContain('6 credited trait hits');
    expect(document.querySelectorAll('.trait-hit-badge b').length).toBeGreaterThan(3);
    expect(document.querySelector('.round-score-breakdown')?.textContent).toContain('x2 hits');
    const displayedTotal = document.querySelector('.round-total-panel strong')?.textContent;
    expect(displayedTotal).toContain('points');
    act(() => { vi.advanceTimersByTime(600); });
    expect(document.querySelector('.round-total-panel strong')?.textContent).toContain('11.5 points');
    expect(document.querySelector('.result-summary')?.textContent).toContain('Matched: Terrestrial planet, Has no natural moon, Has natural moons');
    expect(document.querySelector('.result-summary')?.textContent).toContain('Missed: Gas giant, Has a ring system');
    expect(document.querySelector('.daily-stats')?.textContent).toContain('points');
    expect(screen.queryByRole('textbox', { name: 'solar system object answer 1' })).toBeNull();
    transition();
    expect(document.querySelector('.progress-label')?.textContent).toContain('ROUND 3 / 3');
    expect(document.querySelector('.category-label')?.textContent).toContain('History');
  });

  it('restores submitted feedback and its pending transition after refresh without rescore', () => {
    const view = render(<App />);
    beginScienceRound();
    enterAnswers('solar system object', ['Mercury', 'Venus', 'Jupiter']);
    submit();
    reveal();
    expect(document.querySelector('.compact-result')?.textContent).toContain('ROUND 2 RESULT');
    const saved = JSON.parse(localStorage.getItem('daily-puzzle-hub.collector.v3') ?? 'null');
    expect(saved.days['2026-12-25']['sci-01']).toMatchObject({ scoringVersion: 3, baseScore: expect.any(Number), bonusScore: expect.any(Number), earnedTiers: expect.any(Array), roundBreakdown: expect.objectContaining({ scoringVersion: 3 }) });
    view.unmount();

    render(<App />);
    reveal();
    expect(document.querySelector('.compact-result')?.textContent).toContain('ROUND 2 RESULT');
    transition();
    expect(document.querySelector('.category-label')?.textContent).toContain('History');
    const after = JSON.parse(localStorage.getItem('daily-puzzle-hub.collector.v3') ?? 'null');
    expect(after.days['2026-12-25']['sci-01'].score).toBe(saved.days['2026-12-25']['sci-01'].score);
  });

  it('resets the visible round at midnight UTC while retaining the previous date result', () => {
    vi.setSystemTime(new Date('2026-12-25T23:59:56.000Z'));
    render(<App />);
    start();
    enterAnswers('country', ['France', 'Germany', 'Austria']);
    submit();
    act(() => { vi.advanceTimersByTime(1100); });
    expect(document.querySelector('.progress-label')?.textContent).toContain('READY');
    expect(document.querySelector('.category-label')?.textContent).toContain('DAILY CHALLENGE');
    expect(document.querySelector('.daily-stats')?.textContent).toContain('0 points');
    const saved = JSON.parse(localStorage.getItem('daily-puzzle-hub.collector.v3') ?? 'null');
    expect(saved.days['2026-12-25']['geo-01'].submitted).toBe(true);
    expect(document.querySelector('.start-challenge-button')).toBeTruthy();
  });

  it('preserves a saved scoring-version-2 result without retroactive rescore', () => {
    const old = { version: 3, days: { '2026-12-25': { 'geo-01': { submitted: true, score: 37.5, answerIds: ['france', 'germany', 'austria'], matchedTraitIds: ['eu-member'], missingTraitIds: ['landlocked'], scoringVersion: 2, baseScore: 4, bonusScore: 1.5, earnedTiers: ['rare'] } } } };
    localStorage.setItem('daily-puzzle-hub.collector.v3', JSON.stringify(old));
    render(<App />);
    expect(JSON.parse(localStorage.getItem('daily-puzzle-hub.collector.v3') ?? 'null').days['2026-12-25']['geo-01']).toMatchObject({ score: 37.5, scoringVersion: 2, baseScore: 4, bonusScore: 1.5 });
  });
});
