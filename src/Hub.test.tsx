import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import App from './App';
import { days, topicById } from './games/collector/rules';
import { chainPuzzleForDate } from './games/domino/chain';
import { footnotePromptsForDate } from './games/footnote/rules';
import { utcDateToday } from './lib/progress';

afterEach(() => { cleanup(); localStorage.clear(); });

describe('shared daily game hub', () => {
  it('switches games from the compact accessible menu without replacing the shared shell', () => {
    render(<App />);
    expect(document.querySelector('.app-shell')?.getAttribute('data-theme')).toBe('collector');
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.getByRole('button', { name: /start collecting/i })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Choose game' }));
    expect(screen.getByRole('menu', { name: 'Choose a daily game' })).toBeTruthy();
    fireEvent.click(screen.getByRole('menuitemradio', { name: /Domino/ }));
    expect(document.querySelector('.app-shell')?.getAttribute('data-theme')).toBe('domino');
    expect(screen.getByRole('heading', { name: 'Domino' })).toBeTruthy();
    expect(screen.queryByRole('textbox', { name: 'country answer 1' })).toBeNull();
    expect(screen.getByRole('button', { name: /start chain/i })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Choose game' }));
    fireEvent.click(screen.getByRole('menuitemradio', { name: /Footnote/ }));
    expect(document.querySelector('.app-shell')?.getAttribute('data-theme')).toBe('footnote');
    expect(screen.getByRole('heading', { name: 'Footnote' })).toBeTruthy();
    expect(document.querySelectorAll('.footnote-clue')).toHaveLength(0);
    expect(screen.getByRole('button', { name: /open the archive/i })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Choose game' }));
    fireEvent.click(screen.getByRole('menuitemradio', { name: /Collector/ }));
    expect(document.querySelector('.app-shell')?.getAttribute('data-theme')).toBe('collector');
    expect(screen.queryByRole('textbox')).toBeNull();
  }, 15_000);

  it('keeps every daily prompt, category, anchor, clue and hint out of pre-start DOM', () => {
    const date = utcDateToday();
    const collectorDay = days.find((candidate) => candidate.date === date) ?? days[0];
    const collectorRound = collectorDay.rounds[0];
    const collectorTopic = topicById.get(collectorRound.topicId);
    const domino = chainPuzzleForDate(date);
    const footnote = footnotePromptsForDate(date)[0];
    render(<App />);
    const assertAbsent = (values: (string | undefined)[]) => values.filter(Boolean).forEach((value) => expect(document.body.textContent).not.toContain(value));
    assertAbsent([collectorRound.title, collectorRound.prompt, collectorTopic?.category, ...(collectorTopic?.traits ?? []).map((trait) => trait.label)]);
    fireEvent.click(screen.getByRole('button', { name: 'Choose game' }));
    fireEvent.click(screen.getByRole('menuitemradio', { name: /Domino/ }));
    assertAbsent([domino.startAnchor, domino.categories[0], domino.categories[1], domino.categories[2]]);
    expect(document.querySelector('.domino-progress')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Choose game' }));
    fireEvent.click(screen.getByRole('menuitemradio', { name: /Footnote/ }));
    assertAbsent([footnote.title, footnote.hint, ...footnote.clues.flatMap((clue) => [clue.name, clue.detail])]);
    expect(document.querySelectorAll('.footnote-clue')).toHaveLength(0);
    expect(document.querySelector('.domino-progress')).toBeNull();
  });

  it('dismisses the game menu with Escape and outside pointer, and keeps a saved start on game switch', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /start collecting/i }));
    const savedFlow = JSON.parse(localStorage.getItem('daily-puzzle-hub.collector.flow.v1') ?? '{}');
    expect(Object.values(savedFlow)[0]).toMatchObject({ phase: 'countdown' });
    fireEvent.click(screen.getByRole('button', { name: 'Choose game' }));
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('menu')).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Choose game' }));
    fireEvent.click(screen.getByRole('button', { name: 'Choose game' }));
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole('menu')).toBeNull();
    expect(localStorage.getItem('daily-puzzle-hub.collector.flow.v1')).toBeTruthy();
  });

  it('persists the accessible sound toggle preference', () => {
    render(<App />);
    const toggle = screen.getByRole('button', { name: 'Turn sound off' });
    fireEvent.click(toggle);
    expect(screen.getByRole('button', { name: 'Turn sound on' }).getAttribute('aria-pressed')).toBe('false');
    expect(localStorage.getItem('daily-puzzle-hub.sound.v1')).toBe('off');
    cleanup();
    render(<App />);
    expect(screen.getByRole('button', { name: 'Turn sound on' }).getAttribute('aria-pressed')).toBe('false');
  });
});
