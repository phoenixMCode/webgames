import { describe, expect, it } from 'vitest';
import { attemptOutcome } from './attempt-outcome';

describe('shared timed answer policy', () => {
  it.each([
    ['Collector', true, false, false, false, 'retry'],
    ['Domino', true, false, false, false, 'retry'],
    ['Footnote', true, false, false, false, 'retry'],
    ['Collector', true, false, true, false, 'accept'],
    ['Domino', true, false, true, false, 'accept'],
    ['Footnote', true, false, true, false, 'accept'],
    ['Collector', true, false, false, true, 'timeout'],
    ['Domino', true, false, false, true, 'timeout'],
    ['Footnote', true, false, false, true, 'timeout'],
    ['Collector', false, false, true, false, 'ignore'],
    ['Domino', true, true, true, false, 'ignore'],
    ['Footnote', false, true, false, true, 'ignore'],
  ] as const)('%s: running=%s locked=%s valid=%s expired=%s => %s', (_game, running, locked, valid, expired, expected) => {
    expect(attemptOutcome({ running, locked, valid, expired })).toBe(expected);
  });
});
