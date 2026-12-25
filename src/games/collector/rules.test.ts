import { describe, expect, it } from 'vitest';
import { assessAnswers, days, resolveAnswer, searchAnswers, topicById } from './rules';

describe('Collector answer lookup and scoring', () => {
  const science = topicById.get('planets')!;
  const scienceRound = days[0].rounds.find((candidate) => candidate.topicId === 'planets')!;

  it('normalizes capitalization and accents, resolves aliases, and rejects unconfirmed typos', () => {
    expect(resolveAnswer('mErCuRy', science)?.id).toBe('mercury');
    expect(resolveAnswer('Mercuury', science)).toBeUndefined();
    expect(resolveAnswer('Ise Jingu', topicById.get('heritage')!)?.id).toBe('ise-grand-shrine');
    expect(resolveAnswer('Ise Jingū', topicById.get('heritage')!)?.id).toBe('ise-grand-shrine');
  });

  it('searches canonical names, aliases, partial names and transposed spelling errors', () => {
    expect(searchAnswers('halley', science).map((answer) => answer.id)).toContain('halley-comet');
    expect(searchAnswers('Mercuury', science).map((answer) => answer.id)).toContain('mercury');
    expect(searchAnswers('Ise Ji', topicById.get('heritage')!).map((answer) => answer.id)).toContain('ise-grand-shrine');
    expect(searchAnswers('panda', topicById.get('wildlife')!).map((answer) => answer.id)).toContain('giant-panda');
  });

  it('does not silently resolve a spelling that could mean two entities', () => {
    const ambiguousTopic = {
      id: 'ambiguous', category: 'Test', answerType: 'name', traits: [],
      answers: [
        { id: 'one', canonical: 'Bark', aliases: [], facts: {} },
        { id: 'two', canonical: 'Bare', aliases: [], facts: {} },
      ],
    };
    expect(resolveAnswer('Barc', ambiguousTopic)).toBeUndefined();
  });

  it('rejects empty, unrecognized and duplicate entries before scoring', () => {
    expect(assessAnswers(['Mercury', '', 'Jupiter'], science, scienceRound).kind).toBe('incomplete');
    expect(assessAnswers(['Mercury', 'Venus', 'unknown'], science, scienceRound).kind).toBe('invalid');
    expect(assessAnswers(['Mercury', 'Mercury', 'Jupiter'], science, scienceRound).kind).toBe('duplicate');
  });

  it('scores unique traits, so overlapping entities do not add duplicate points', () => {
    const result = assessAnswers(['Mercury', 'Venus', 'Earth'], science, scienceRound);
    expect(result.kind).toBe('result');
    if (result.kind !== 'result') throw new Error('expected a scored result');
    expect(result.score).toBe(3);
    expect(result.matched).toEqual(['terrestrial', 'no-natural-moon', 'natural-moon']);
    expect(result.missing).toEqual(['gas-giant', 'rings']);
  });

  it('awards a perfect five points for a trio covering all five traits', () => {
    const result = assessAnswers(['Mercury', 'Venus', 'Jupiter'], science, scienceRound);
    expect(result.kind).toBe('result');
    if (result.kind === 'result') expect(result.score).toBe(5);
  });

  it('validates three distinct topics, complete searchable banks and a neutral answer in every scheduled round', () => {
    for (const day of days) {
      expect(day.rounds).toHaveLength(3);
      expect(new Set(day.rounds.map((item) => item.topicId)).size).toBe(3);
      for (const scheduledRound of day.rounds) {
        const topic = topicById.get(scheduledRound.topicId)!;
        expect(topic.answers.length).toBeGreaterThanOrEqual(9);
        expect(topic.answers.some((answer) => !scheduledRound.requiredTraitIds.some((id) => answer.facts[id]))).toBe(true);
        let solutions = 0;
        for (let first = 0; first < topic.answers.length; first += 1) {
          for (let second = first + 1; second < topic.answers.length; second += 1) {
            for (let third = second + 1; third < topic.answers.length; third += 1) {
              const trio = [topic.answers[first], topic.answers[second], topic.answers[third]];
              if (assessAnswers(trio.map((answer) => answer.canonical), topic, scheduledRound).kind === 'result' && assessAnswers(trio.map((answer) => answer.canonical), topic, scheduledRound).score === 5) solutions += 1;
            }
          }
        }
        expect(solutions, `${day.date} ${scheduledRound.id}`).toBeGreaterThan(1);
      }
    }
  });
});
