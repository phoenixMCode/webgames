import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import App from './App';

afterEach(() => { cleanup(); localStorage.clear(); });

describe('shared daily game hub', () => {
  it('switches between Collector, Domino, and Footnote without replacing the shared shell', () => {
    render(<App />);
    expect(screen.getByRole('combobox', { name: 'country answer 1' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Domino/ }));
    expect(screen.getByRole('heading', { name: 'Domino' })).toBeTruthy();
    expect(screen.queryByRole('combobox', { name: 'country answer 1' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Footnote/ }));
    expect(screen.getByRole('heading', { name: 'Footnote' })).toBeTruthy();
    expect(document.querySelectorAll('.footnote-clue')).toHaveLength(3);
    fireEvent.click(screen.getByRole('button', { name: /Collector/ }));
    expect(screen.getByRole('combobox', { name: 'country answer 1' })).toBeTruthy();
  });
});
