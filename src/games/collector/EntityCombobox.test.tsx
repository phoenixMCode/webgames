import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import EntityCombobox from './EntityCombobox';
import { topicById } from './rules';

describe('entity answer field', () => {
  it('keeps typed text intact until Enter, then canonicalizes without opening suggestions', () => {
    const onChange = vi.fn();
    const view = render(<EntityCombobox index={0} value="" topic={topicById.get('planets')!} disabled={false} onChange={onChange} />);
    const input = screen.getByRole('textbox', { name: 'solar system object answer 1' });
    fireEvent.change(input, { target: { value: 'Mercuury' } });
    view.rerender(<EntityCombobox index={0} value="Mercuury" topic={topicById.get('planets')!} disabled={false} onChange={onChange} />);
    expect(input).toHaveProperty('value', 'Mercuury');
    expect(screen.queryByRole('listbox')).toBeNull();
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onChange).toHaveBeenLastCalledWith('Mercury');
    expect(screen.queryByRole('listbox')).toBeNull();
  });

  it('canonicalizes recognized aliases on blur and keeps unknown text with an explanation', () => {
    const onChange = vi.fn();
    const view = render(<EntityCombobox index={0} value="USA" topic={topicById.get('world-geography')!} disabled={false} onChange={onChange} />);
    let input = screen.getByRole('textbox', { name: 'country answer 1' });
    fireEvent.blur(input);
    expect(onChange).toHaveBeenCalledWith('United States');

    view.rerender(<EntityCombobox index={0} value="Atlantis" topic={topicById.get('world-geography')!} disabled={false} onChange={onChange} />);
    input = screen.getByRole('textbox', { name: 'country answer 1' });
    fireEvent.blur(input);
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(screen.getByText(/Not recognized as a country/)).toBeTruthy();
    expect(input).toHaveProperty('value', 'Atlantis');
  });

  it('keeps ambiguous food names unchanged and explains the ambiguity on blur', () => {
    const onChange = vi.fn();
    const topic = {
      id: 'ambiguous-food', category: 'Food', answerType: 'food', traits: [], answers: [
        { id: 'bark-snack', canonical: 'Bark', aliases: [], facts: {} },
        { id: 'bare-fruit', canonical: 'Bare', aliases: [], facts: {} },
      ],
    };
    render(<EntityCombobox index={0} value="Barc" topic={topic} disabled={false} onChange={onChange} />);
    const input = screen.getByRole('textbox', { name: 'food answer 1' });
    fireEvent.blur(input);
    expect(onChange).not.toHaveBeenCalled();
    expect(input).toHaveProperty('value', 'Barc');
    expect(screen.getByText(/could be more than one food/i)).toBeTruthy();
  });
});
