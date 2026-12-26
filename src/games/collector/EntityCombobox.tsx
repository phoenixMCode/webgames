import { useId, useMemo, useState } from 'react';
import { searchAnswers } from './rules';
import type { Topic } from '../../types';

type Props = {
  index: number;
  value: string;
  topic: Topic;
  disabled: boolean;
  onChange: (value: string) => void;
  onSelect?: () => void;
};

export default function EntityCombobox({ index, value, topic, disabled, onChange, onSelect }: Props) {
  const generatedId = useId().replace(/:/g, '');
  const inputId = `answer-${generatedId}`;
  const listId = `suggestions-${generatedId}`;
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const suggestions = useMemo(() => searchAnswers(value, topic), [value, topic]);
  const activeId = open && activeIndex >= 0 ? `${listId}-option-${activeIndex}` : undefined;

  function choose(canonical: string) {
    onChange(canonical);
    onSelect?.();
    setOpen(false);
    setActiveIndex(-1);
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown' && suggestions.length) {
      event.preventDefault();
      setOpen(true);
      setActiveIndex((current) => (current + 1) % suggestions.length);
    } else if (event.key === 'ArrowUp' && suggestions.length) {
      event.preventDefault();
      setOpen(true);
      setActiveIndex((current) => current <= 0 ? suggestions.length - 1 : current - 1);
    } else if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
      event.preventDefault();
      const selected = open ? suggestions[activeIndex >= 0 ? activeIndex : 0] : undefined;
      if (selected) choose(selected.canonical);
    } else if (event.key === 'Escape' && open) {
      event.preventDefault();
      setOpen(false);
      setActiveIndex(-1);
    }
  }

  return <div className="answer-combobox">
    <label className="answer-field" htmlFor={inputId}>
      <span>{index + 1}</span>
      <input
        id={inputId}
        role="combobox"
        aria-label={`${topic.answerType} answer ${index + 1}`}
        aria-autocomplete="list"
        aria-haspopup="listbox"
        aria-expanded={open && suggestions.length > 0}
        aria-controls={listId}
        aria-activedescendant={activeId}
        value={value}
        onChange={(event) => { onChange(event.target.value); setOpen(true); setActiveIndex(-1); }}
        onFocus={() => { if (value.trim()) setOpen(true); }}
        onBlur={() => { setOpen(false); setActiveIndex(-1); }}
        onKeyDown={handleKeyDown}
        placeholder={`${topic.answerType} ${index + 1}`}
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="off"
        enterKeyHint="done"
        spellCheck="false"
        disabled={disabled}
      />
    </label>
    {open && suggestions.length > 0 && <div className="suggestion-list" id={listId} role="listbox" aria-label={`${topic.category} suggestions`}>
      {suggestions.map((answer, optionIndex) => <div
        className={`suggestion-option ${activeIndex === optionIndex ? 'suggestion-active' : ''}`}
        key={answer.id}
        id={`${listId}-option-${optionIndex}`}
        role="option"
        aria-selected={activeIndex === optionIndex}
        onPointerDown={(event) => event.preventDefault()}
        onClick={() => choose(answer.canonical)}
      >{answer.canonical}</div>)}
    </div>}
  </div>;
}
