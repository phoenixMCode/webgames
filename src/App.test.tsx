import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import App from './App';

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-25T12:00:00.000Z'));
  localStorage.clear();
  localStorage.setItem('daily-puzzle-hub.help.collector.v1', 'seen');
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

function selectRound(index: number) {
  fireEvent.click(within(screen.getByRole('navigation', { name: 'Daily rounds' })).getAllByRole('button')[index]);
}

function enterAnswers(type: string, answers: string[]) {
  answers.forEach((answer, index) => fireEvent.change(screen.getByRole('textbox', { name: `${type} answer ${index + 1}` }), { target: { value: answer } }));
}

function submit() { fireEvent.click(screen.getByRole('button', { name: /submit and score/i })); }
function start() { fireEvent.click(screen.getByRole('button', { name: /play the daily skyward sprint/i })); }
function unlockScience() {
  start();
  enterAnswers('country', ['France', 'Germany', 'Austria']);
  submit();
  selectRound(1);
  start();
}

describe('Collector one-shot rounds', () => {
  it('shows three topic rounds and switches one question at a time', () => {
    render(<App />);
    expect(document.querySelector('.progress-label')?.textContent).toContain('ROUND 1 / 3');
    expect(screen.getAllByRole('textbox')).toHaveLength(3);
    expect((screen.getByRole('textbox', { name: 'country answer 1' }).closest('fieldset') as HTMLFieldSetElement).disabled).toBe(true);
    expect(screen.getByRole('button', { name: /play the daily skyward sprint/i })).toBeTruthy();
    start();
    expect(screen.getAllByRole('textbox')).toHaveLength(3);
    enterAnswers('country', ['France', 'Germany', 'Austria']);
    submit();
    selectRound(1);
    start();
    expect(document.querySelector('.category-label')?.textContent).toContain('Science');
    expect((within(screen.getByRole('navigation', { name: 'Daily rounds' })).getAllByRole('button')[2] as HTMLButtonElement).disabled).toBe(true);
  });

  it('validates empty, unknown and duplicate names without scoring', () => {
    render(<App />);
    unlockScience();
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
    expect(screen.getByRole('button', { name: /submit and score/i }).hasAttribute('disabled')).toBe(false);
  });

  it('scores overlapping facts once, locks a partial result and permits advancing', () => {
    render(<App />);
    unlockScience();
    enterAnswers('solar system object', ['Mercury', 'Venus', 'Earth']);
    submit();
    expect(screen.getByRole('status').textContent).toContain('3 base +');
    expect(document.querySelector('.result-summary')?.textContent).toContain('Matched: Terrestrial planet, Has no natural moon, Has natural moons');
    expect(document.querySelector('.result-summary')?.textContent).toContain('Missed: Gas giant, Has a ring system');
    expect(document.querySelector('.daily-stats')?.textContent).toContain('/ 45 points');
    expect(screen.getByRole('textbox', { name: 'solar system object answer 1' }).hasAttribute('disabled')).toBe(true);
    expect(document.querySelector('.submit-button')?.hasAttribute('disabled')).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: /next question/i }));
    expect(document.querySelector('.progress-label')?.textContent).toContain('ROUND 3 / 3');
  });

  it('awards five points for a perfect trio and restores a submitted score after refresh', () => {
    const view = render(<App />);
    unlockScience();
    enterAnswers('solar system object', ['Mercury', 'Venus', 'Jupiter']);
    submit();
    expect(document.querySelector('.score-reveal')?.textContent).toContain('ROUND 2 RESULT');
    expect(document.querySelector('.daily-stats')?.textContent).toContain('/ 45 points');
    const saved = JSON.parse(localStorage.getItem('daily-puzzle-hub.collector.v3') ?? 'null');
    expect(saved.days['2026-12-25']['sci-01']).toMatchObject({ scoringVersion: 2, baseScore: 5, bonusScore: expect.any(Number), earnedTiers: expect.any(Array) });
    view.unmount();

    render(<App />);
    selectRound(1);
    expect(document.querySelector('.score-reveal')?.textContent).toContain('ROUND 2 RESULT · 9.5/15 PTS');
    expect((screen.getByRole('textbox', { name: 'solar system object answer 1' }) as HTMLInputElement).value).toBe('Mercury');
    expect(document.querySelector('.submit-button')?.hasAttribute('disabled')).toBe(true);
  });

  it('resets the visible daily score at midnight UTC', () => {
    vi.setSystemTime(new Date('2026-12-25T23:59:59.000Z'));
    render(<App />);
    unlockScience();
    enterAnswers('solar system object', ['Mercury', 'Venus', 'Earth']);
    submit();
    expect(document.querySelector('.daily-stats')?.textContent).toContain('/ 45 points');
    act(() => { vi.advanceTimersByTime(1100); });
    expect(document.querySelector('.progress-label')?.textContent).toContain('ROUND 1 / 3');
    expect(document.querySelector('.category-label')?.textContent).toContain('Geography');
    expect(document.querySelector('.daily-stats')?.textContent).toContain('0 / 45 points');
    expect(screen.getAllByRole('textbox')).toHaveLength(3);
    expect((screen.getByRole('textbox', { name: 'country answer 1' }).closest('fieldset') as HTMLFieldSetElement).disabled).toBe(true);
  });
});
