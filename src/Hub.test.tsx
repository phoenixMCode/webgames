import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import App from './App';

afterEach(() => { cleanup(); localStorage.clear(); });

describe('shared daily game hub', () => {
  it('switches between Collector, Domino, and Footnote without replacing the shared shell', () => {
    render(<App />);
    expect(document.querySelector('.app-shell')?.getAttribute('data-theme')).toBe('collector');
    expect((screen.getByRole('textbox', { name: 'country answer 1' }).closest('fieldset') as HTMLFieldSetElement).disabled).toBe(true);
    expect(screen.getByRole('button', { name: /play the daily skyward sprint/i })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Domino/ }));
    expect(document.querySelector('.app-shell')?.getAttribute('data-theme')).toBe('domino');
    expect(screen.getByRole('heading', { name: 'Domino' })).toBeTruthy();
    expect(screen.queryByRole('textbox', { name: 'country answer 1' })).toBeNull();
    expect(screen.getByRole('button', { name: /play the daily letter trail/i })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Footnote/ }));
    expect(document.querySelector('.app-shell')?.getAttribute('data-theme')).toBe('footnote');
    expect(screen.getByRole('heading', { name: 'Footnote' })).toBeTruthy();
    expect(document.querySelectorAll('.footnote-clue')).toHaveLength(3);
    expect(screen.getByRole('button', { name: /play the daily archive quest/i })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Collector/ }));
    expect(document.querySelector('.app-shell')?.getAttribute('data-theme')).toBe('collector');
    expect(screen.getByRole('textbox', { name: 'country answer 1' })).toBeTruthy();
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
