import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import App from './App';

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-25T12:00:00.000Z'));
  localStorage.clear();
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

function enterAnswers(answers: string[]) {
  answers.forEach((answer, index) => fireEvent.change(screen.getByRole('textbox', { name: `planet answer ${index + 1}` }), { target: { value: answer } }));
}

describe('Collector daily play', () => {
  it('shows one round at a time with three topic rounds and a 1/3 progress indicator', () => {
    render(<App />);
    expect(screen.getByText('ROUND 1 / 3')).toBeTruthy();
    expect(screen.getAllByRole('textbox')).toHaveLength(3);
    const nav = screen.getByRole('navigation', { name: 'Daily rounds' });
    const tabs = within(nav).getAllByRole('button');
    fireEvent.click(tabs[1]);
    expect(screen.getByText('Science · planets')).toBeTruthy();
    fireEvent.click(tabs[2]);
    expect(screen.getByText('History · heritage sites')).toBeTruthy();
    fireEvent.click(tabs[0]);
    expect(screen.getByText('Geography · countries')).toBeTruthy();
  });

  it('keeps invalid and duplicate entries from counting, allows retries, then persists a solve', () => {
    const view = render(<App />);
    fireEvent.click(within(screen.getByRole('navigation', { name: 'Daily rounds' })).getAllByRole('button')[1]);
    enterAnswers(['Mercury', 'Mercury', 'Saturn']);
    fireEvent.click(screen.getByRole('button', { name: /submit guess/i }));
    expect(screen.getByRole('status').textContent).toContain('three different answers');
    expect(document.querySelector('.daily-stats')?.textContent).toContain('0 attempts');
    enterAnswers(['Venus', 'Earth', 'unknown']);
    fireEvent.click(screen.getByRole('button', { name: /submit guess/i }));
    expect(screen.getByText(/did not match this category/)).toBeTruthy();
    expect(document.querySelector('.daily-stats')?.textContent).toContain('0 attempts');

    enterAnswers(['Venus', 'Earth', 'Mars']);
    fireEvent.click(screen.getByRole('button', { name: /submit guess/i }));
    expect(screen.getByText(/Matched 3 of 5 traits/)).toBeTruthy();
    expect(screen.getByText('Gas giant')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /submit guess/i }));
    expect(screen.getByRole('status').textContent).toContain('already submitted that set');
    expect(document.querySelector('.daily-stats')?.textContent).toContain('1 attempt');
    enterAnswers(['Venus', 'Saturn', 'Neptune']);
    fireEvent.click(screen.getByRole('button', { name: /submit guess/i }));
    expect(screen.getByText('The facts behind your finds')).toBeTruthy();
    expect(document.querySelector('.daily-stats')?.textContent).toContain('2 attempts');
    expect(screen.getAllByText('Saturn').length).toBeGreaterThan(0);
    view.unmount();

    render(<App />);
    fireEvent.click(within(screen.getByRole('navigation', { name: 'Daily rounds' })).getAllByRole('button')[1]);
    expect(screen.getByText('The facts behind your finds')).toBeTruthy();
    expect(document.querySelector('.daily-stats')?.textContent).toContain('2 attempts');
    expect(screen.getAllByText('Saturn').length).toBeGreaterThan(0);
  });

  it('starts a fresh cabinet at midnight UTC without carrying attempts forward', () => {
    vi.setSystemTime(new Date('2026-12-25T23:59:59.000Z'));
    render(<App />);
    fireEvent.click(within(screen.getByRole('navigation', { name: 'Daily rounds' })).getAllByRole('button')[1]);
    enterAnswers(['Venus', 'Earth', 'Mars']);
    fireEvent.click(screen.getByRole('button', { name: /submit guess/i }));
    expect(document.querySelector('.daily-stats')?.textContent).toContain('1 attempt');
    act(() => { vi.advanceTimersByTime(1100); });
    expect(screen.getByText('ROUND 1 / 3')).toBeTruthy();
    expect(screen.getByText('Nature · animals')).toBeTruthy();
    expect(document.querySelector('.daily-stats')?.textContent).toContain('0 attempts');
  });
});
