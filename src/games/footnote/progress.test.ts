import { describe, expect, it } from 'vitest';
import { reconcileFootnoteProgress, type FootnoteProgress } from './progress';

describe('Footnote progress reconciliation', () => {
  it('restores newly verified guesses, including revealed results, without changing other progress', () => {
    const rejectedDays: FootnoteProgress = {
      '2026-12-26': { hintUsed: false, attempted: true, finished: false, score: 0, guess: 'Paris', reviewSaved: true },
      '2027-01-13': { hintUsed: true, attempted: true, finished: true, score: 1, guess: 'rotates backwards', reviewSaved: false },
      '2027-01-10': { hintUsed: true, attempted: true, finished: true, score: 1, guess: 'rotates backwards', reviewSaved: false },
      '2026-12-25': { hintUsed: false, attempted: true, finished: true, score: 0, guess: 'not retrograde rotation', reviewSaved: false },
    };

    const reconciled = reconcileFootnoteProgress(rejectedDays);

    expect(reconciled['2026-12-26']).toEqual({ ...rejectedDays['2026-12-26'], finished: true, score: 3 });
    expect(reconciled['2027-01-13']).toEqual({ ...rejectedDays['2027-01-13'], score: 2 });
    expect(reconciled['2027-01-10']).toEqual(rejectedDays['2027-01-10']);
    expect(reconciled['2026-12-25']).toEqual(rejectedDays['2026-12-25']);
    expect(rejectedDays['2026-12-26'].finished).toBe(false);
  });

  it('does not update progress that has no submitted guess or still does not match', () => {
    const progress: FootnoteProgress = {
      '2026-12-26': { hintUsed: false, attempted: false, finished: true, score: 1, guess: '', reviewSaved: false },
      '2026-12-27': { hintUsed: false, attempted: true, finished: false, score: 0, guess: 'not echolocation', reviewSaved: false },
    };

    expect(reconcileFootnoteProgress(progress)).toBe(progress);
  });
});
