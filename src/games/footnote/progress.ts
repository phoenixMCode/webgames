import { connectionForGuess, footnotePuzzleForDate } from './rules';

export type FootnoteDay = { hintUsed: boolean; attempted: boolean; finished: boolean; score: number; guess: string; reviewSaved: boolean; deadlineAt?: number; scoringVersion?: 2; baseScore?: number; bonusScore?: number; earnedTiers?: import('../../lib/rarity').RarityTier[] };
export type FootnoteProgress = Record<string, FootnoteDay>;

export const emptyFootnoteDay = (): FootnoteDay => ({ hintUsed: false, attempted: false, finished: false, score: 0, guess: '', reviewSaved: false });

export function reconcileFootnoteProgress(progress: FootnoteProgress): FootnoteProgress {
  let reconciled = progress;
  for (const [date, entry] of Object.entries(progress)) {
    if (!entry?.attempted || !entry.guess?.trim()) continue;
    if (!connectionForGuess(entry.guess, footnotePuzzleForDate(date))) continue;
    const score = entry.hintUsed ? 2 : 3;
    if (entry.finished && entry.score === score) continue;
    if (reconciled === progress) reconciled = { ...progress };
    reconciled[date] = { ...entry, finished: true, score };
  }
  return reconciled;
}
