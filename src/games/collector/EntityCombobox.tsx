import { useId, useState } from 'react';
import { resolveAnswerInput } from './rules';
import type { Topic } from '../../types';

type Props = {
  index: number;
  value: string;
  topic: Topic;
  disabled: boolean;
  validationMessage?: string;
  onChange: (value: string) => void;
  onSelect?: () => void;
};

export default function EntityCombobox({ index, value, topic, disabled, validationMessage, onChange, onSelect }: Props) {
  const generatedId = useId().replace(/:/g, '');
  const inputId = `answer-${generatedId}`;
  const helpId = `answer-help-${generatedId}`;
  const [message, setMessage] = useState('');
  const visibleMessage = validationMessage || message;

  function commit() {
    if (!value.trim()) return;
    const resolution = resolveAnswerInput(value, topic);
    if (resolution.kind === 'matched') {
      if (value !== resolution.answer.canonical) {
        onChange(resolution.answer.canonical);
        onSelect?.();
      }
      setMessage('');
      return;
    }
    setMessage(resolution.kind === 'ambiguous'
      ? `This could be more than one ${topic.answerType}. Add more detail.`
      : `Not recognized as a ${topic.answerType}. Your text was kept.`);
  }

  return <div className="answer-combobox">
    <label className="answer-field" htmlFor={inputId}>
      <span>{index + 1}</span>
      <input
        id={inputId}
        aria-label={`${topic.answerType} answer ${index + 1}`}
        aria-invalid={Boolean(visibleMessage)}
        aria-describedby={visibleMessage ? helpId : undefined}
        value={value}
        onChange={(event) => { onChange(event.target.value); setMessage(''); }}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
            event.preventDefault();
            commit();
          }
        }}
        placeholder={`${topic.answerType} ${index + 1}`}
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="off"
        enterKeyHint="done"
        spellCheck="false"
        disabled={disabled}
      />
    </label>
    {visibleMessage && <small id={helpId} className="answer-explanation" aria-live="polite">{visibleMessage}</small>}
  </div>;
}
