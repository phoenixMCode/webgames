import { describe, expect, it } from 'vitest';
import { assessAnswers, days, resolveAnswer, topicById } from './rules';

describe('typed Collector answers', () => {
  const science = topicById.get('planets')!;
  const round = days[0].rounds.find((candidate) => candidate.topicId === 'planets')!;

  it('accepts aliases, capitalization, and an unambiguous one-character typo', () => {
    expect(resolveAnswer('mErCuRi', science)?.id).toBe('mercury');
    expect(resolveAnswer('JUPITER', science)?.id).toBe('jupiter');
    expect(resolveAnswer('The Netherlands', topicById.get('countries')!)?.id).toBe('netherlands');
  });

  it('rejects unknown entries and duplicate answers before assessing traits', () => {
    expect(assessAnswers(['Mercury', 'Saturn', 'not a planet'], science, round).kind).toBe('invalid');
    expect(assessAnswers(['Mercury', 'Mercury', 'Saturn'], science, round).kind).toBe('duplicate');
  });

  it('reports matched and missing traits after a valid but incomplete trio', () => {
    const result = assessAnswers(['Venus', 'Earth', 'Mars'], science, round);
    expect(result.kind).toBe('miss');
    if (result.kind !== 'miss') throw new Error('expected a miss');
    expect(result.matched).toHaveLength(3);
    expect(result.missing).toEqual(['gas-giant', 'rings']);
  });

  it('solves with three distinct answers whose union covers all five traits', () => {
    const result = assessAnswers(['Venus', 'Saturn', 'Neptune'], science, round);
    expect(result.kind).toBe('solved');
    if (result.kind === 'solved') expect(result.matched).toHaveLength(5);
  });

  it('has at least one verified winning trio in every scheduled round', () => {
    for (const day of days) {
      expect(day.rounds).toHaveLength(3);
      expect(new Set(day.rounds.map((item) => item.topicId)).size).toBe(3);
      for (const scheduledRound of day.rounds) {
        const topic = topicById.get(scheduledRound.topicId)!;
        let hasWinningTrio = false;
        for (let first = 0; first < topic.answers.length; first += 1) {
          for (let second = first + 1; second < topic.answers.length; second += 1) {
            for (let third = second + 1; third < topic.answers.length; third += 1) {
              const trio = [topic.answers[first], topic.answers[second], topic.answers[third]];
              if (assessAnswers(trio.map((answer) => answer.canonical), topic, scheduledRound).kind === 'solved') hasWinningTrio = true;
            }
          }
        }
        expect(hasWinningTrio, `${day.date} ${scheduledRound.id}`).toBe(true);
      }
    }
  });
});
