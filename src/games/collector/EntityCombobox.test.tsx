import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import EntityCombobox from './EntityCombobox';
import { topicById } from './rules';

describe('accessible entity combobox', () => {
  it('offers a typo match and supports arrow, Enter and Escape keys', () => {
    const onChange = vi.fn();
    const view = render(<EntityCombobox index={0} value="" topic={topicById.get('planets')!} disabled={false} onChange={onChange} />);
    const input = screen.getByRole('combobox', { name: 'solar system object answer 1' });
    fireEvent.change(input, { target: { value: 'Mercuury' } });
    view.rerender(<EntityCombobox index={0} value="Mercuury" topic={topicById.get('planets')!} disabled={false} onChange={onChange} />);
    expect(screen.getByRole('listbox')).toBeTruthy();
    expect(screen.getByRole('option', { name: 'Mercury' })).toBeTruthy();
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    expect(input.getAttribute('aria-activedescendant')).toBeTruthy();
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(screen.queryByRole('listbox')).toBeNull();
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onChange).toHaveBeenLastCalledWith('Mercuury');
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: 'Mercuury' } });
    view.rerender(<EntityCombobox index={0} value="Mercuury" topic={topicById.get('planets')!} disabled={false} onChange={onChange} />);
    expect(onChange).toHaveBeenLastCalledWith('Mercuury');
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onChange).toHaveBeenLastCalledWith('Mercury');
  });

  it('selects aliases with touch and shows no trait or correctness metadata', () => {
    const onChange = vi.fn();
    const view = render(<EntityCombobox index={1} value="" topic={topicById.get('olympic-sports')!} disabled={false} onChange={onChange} />);
    const input = screen.getByRole('combobox', { name: 'sport answer 2' });
    fireEvent.change(input, { target: { value: 'chess' } });
    view.rerender(<EntityCombobox index={1} value="chess" topic={topicById.get('olympic-sports')!} disabled={false} onChange={onChange} />);
    const option = screen.getByRole('option', { name: 'Chess' });
    fireEvent.pointerDown(option, { pointerType: 'touch' });
    fireEvent.click(option);
    expect(onChange).toHaveBeenLastCalledWith('Chess');
    expect(screen.queryByText(/matched|trait|correct/i)).toBeNull();
  });
});
