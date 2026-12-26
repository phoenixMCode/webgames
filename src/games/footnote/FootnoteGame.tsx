import { useEffect, useState } from 'react';
import { dailyGameStreak, loadDailyGameProgress, saveDailyGameProgress } from '../../lib/daily-game-progress';
import { connectionForGuess, footnotePuzzleForDate } from './rules';
import { emptyFootnoteDay, reconcileFootnoteProgress, type FootnoteDay } from './progress';
import type { UiSound } from '../../lib/ui-sounds';
import { Countdown, questionDeadlineAfter, useQuestionClock } from '../../lib/use-question-clock';
import { formatPoints, rarityForOptionCount, scoreWithTier, tierClass, tierNames } from '../../lib/rarity';

type ReviewNote = { date: string; puzzleId: string; guess: string; note: string };
const STORAGE_KEY = 'daily-puzzle-hub.footnote.v1';
const REVIEW_KEY = 'daily-puzzle-hub.footnote.reviews.v1';

export default function FootnoteGame({ date, onSound }: { date: string; onSound: (sound: UiSound) => void }) {
  const puzzle = footnotePuzzleForDate(date);
  const [days, setDays] = useState(() => reconcileFootnoteProgress(loadDailyGameProgress<FootnoteDay>(STORAGE_KEY)));
  const [guess, setGuess] = useState(() => days[date]?.guess ?? '');
  const [reviewOpen, setReviewOpen] = useState(false);
  const [reviewText, setReviewText] = useState('');
  const [notice, setNotice] = useState('');
  const progress = days[date] ?? emptyFootnoteDay();
  const streak = dailyGameStreak(days, date, (entry) => entry.finished);
  const matchedConnection = connectionForGuess(progress.guess, puzzle);
  const accepted = progress.finished && progress.score > 0 && Boolean(matchedConnection);

  useEffect(() => { saveDailyGameProgress(STORAGE_KEY, days); }, [days]);
  function update(change: Partial<FootnoteDay>) {
    setDays((current) => ({ ...current, [date]: { ...(current[date] ?? emptyFootnoteDay()), ...change } }));
  }

  function startQuestion() {
    if (progress.finished || progress.deadlineAt) return;
    update({ deadlineAt: questionDeadlineAfter() });
    onSound('select');
  }

  function expireQuestion() {
    if (progress.finished) return;
    const value = guess.trim();
    const connection = value ? connectionForGuess(value, puzzle) : undefined;
    const base = connection ? progress.hintUsed ? 2 : 3 : 0;
    const award = connection ? scoreWithTier(base, connection.special ? 'special' : rarityForOptionCount(puzzle.connections.length), !progress.hintUsed) : scoreWithTier(0, 'common');
    update({ guess: value, attempted: true, finished: true, score: award.total, scoringVersion: 2, baseScore: award.base, bonusScore: award.bonus, earnedTiers: award.tiers });
    setNotice(connection ? `Time is up. Connection found: ${formatPoints(award.total)} points (${award.base} base + ${formatPoints(award.bonus)} bonus).` : 'Time is up. The connection is revealed; this answer scores 0.');
    onSound(connection ? 'correct' : 'incorrect');
    if (connection) window.setTimeout(() => onSound('complete'), 220);
  }

  function submitGuess(event: React.FormEvent) {
    event.preventDefault();
    const value = guess.trim();
    if (!value || !progress.deadlineAt || progress.attempted || progress.finished) return;
    const connection = connectionForGuess(value, puzzle);
    const base = connection ? progress.hintUsed ? 2 : 3 : 0;
    const award = connection ? scoreWithTier(base, connection.special ? 'special' : rarityForOptionCount(puzzle.connections.length), !progress.hintUsed) : scoreWithTier(0, 'common');
    update({ guess: value, attempted: true, finished: Boolean(connection), score: award.total, scoringVersion: 2, baseScore: award.base, bonusScore: award.bonus, earnedTiers: award.tiers });
    setNotice(connection ? `Connection found: ${formatPoints(award.total)} points (${award.base} base + ${formatPoints(award.bonus)} bonus).` : 'That wording is not in today’s verified set. Save it as a local review note or reveal the curated connection.');
    onSound(connection ? 'correct' : 'incorrect');
    if (connection) window.setTimeout(() => onSound('complete'), 220);
  }

  function saveReview() {
    const stored = loadDailyGameProgress<ReviewNote[]>(REVIEW_KEY);
    const notes = stored[date] ?? [];
    const next = [...notes, { date, puzzleId: puzzle.id, guess: progress.guess, note: reviewText.trim() }];
    saveDailyGameProgress(REVIEW_KEY, { ...stored, [date]: next });
    update({ reviewSaved: true });
    setReviewOpen(false);
    setNotice('Saved on this device. This note is not sent to a reviewer.');
  }

  function reveal() {
    if (progress.finished) return;
    update({ finished: true, score: progress.attempted ? 0 : 1, scoringVersion: 2, baseScore: progress.attempted ? 0 : 1, bonusScore: 0, earnedTiers: [] });
    setNotice(progress.attempted ? 'The curated connection is revealed. Your scored guess remains 0.' : 'Connection revealed for 1 point.');
    onSound('complete');
  }

  const secondsLeft = useQuestionClock(progress.deadlineAt, progress.finished, expireQuestion);

  const scoreCard = `FOOTNOTE · ${date}\n${formatPoints(progress.score)}/9 points\n${progress.scoringVersion === 2 ? `${formatPoints(progress.baseScore ?? progress.score)} base + ${formatPoints(progress.bonusScore ?? 0)} bonus · ${tierNames(progress.earnedTiers)}` : 'Legacy score preserved'}\n${streak} day streak`;
  async function share() { try { await navigator.clipboard.writeText(scoreCard); } catch { /* clipboard can be unavailable */ } }

  return <main id="main" className="main-layout single-game-layout">
    <section className="game-column">
      <div className="game-heading"><div><p className="eyebrow">DAILY FACT FLIGHT</p><h1>Footnote</h1></div><div className="daily-stats"><b>{formatPoints(progress.score)}</b> / 9 points <span className="stat-dot">·</span><b>{streak}</b> day streak</div></div>
      <section className="question-card footnote-card" aria-labelledby="footnote-title">
        <div className="question-topline"><span className="category-label">THREE CLUES · ONE CONNECTION</span><span className="progress-label">{progress.finished ? `${formatPoints(progress.score)}/9 POINTS` : secondsLeft === undefined ? 'NOT STARTED' : <Countdown seconds={secondsLeft} />}</span></div>
        <h2 id="footnote-title">{puzzle.title}</h2>
        <p className="question-prompt">Find one surprising, source-backed fact shared by all three clues. Use your own words or a listed equivalent.</p>
        <div className="footnote-clues">{puzzle.clues.map((clue, index) => <article className="footnote-clue" key={clue.name} style={{ animationDelay: `${index * 90}ms` }}>
          <span className="clue-number">0{index + 1}</span><div><h3>{clue.name}</h3><p>{clue.detail}</p></div><img src={`/assets/collector/symbols/${clue.name.toLowerCase() === 'uranus' ? 'uranus' : clue.name.toLowerCase() === 'pluto' ? 'neptune' : 'venus'}.png`} alt="" />
        </article>)}</div>

        {!progress.deadlineAt && !progress.finished && <button className="start-challenge-button" onClick={startQuestion}>PLAY THE DAILY FACT FLIGHT <span aria-hidden="true">→</span></button>}
        {progress.hintUsed && !progress.finished && <p className="hint-card"><img src="/assets/collector/symbols/lightbulb.png" alt="" />{puzzle.hint}</p>}
        {progress.deadlineAt && !progress.attempted && !progress.finished && <form className="footnote-form" onSubmit={submitGuess}>
          <label htmlFor="connection-answer">Your connection</label><input id="connection-answer" value={guess} onChange={(event) => { setGuess(event.target.value); update({ guess: event.target.value }); }} maxLength={100} placeholder="What connects all three?" autoComplete="off" autoCorrect="off" autoCapitalize="off" enterKeyHint="done" />
          <div className="footnote-actions"><button type="button" className="quiet-button" onClick={() => { update({ hintUsed: true }); onSound('select'); }} disabled={progress.hintUsed}>GET A HINT · 2 PTS IF SOLVED</button><button type="submit" className="submit-button" disabled={!guess.trim()}>SUBMIT CONNECTION <span aria-hidden="true">→</span></button></div>
        </form>}

        {notice && <p className={`feedback-banner ${accepted ? 'success' : 'partial'}`} role="status" aria-live="polite">{notice}</p>}
        {progress.attempted && !progress.finished && <div className="review-panel">
          {!reviewOpen && !progress.reviewSaved && <button className="quiet-button" onClick={() => setReviewOpen(true)}>Save this idea for local review</button>}
          {progress.reviewSaved && <p>Your note is saved locally. No review service is connected.</p>}
          {reviewOpen && <div className="review-form"><label htmlFor="review-note">Why might it connect? (optional)</label><textarea id="review-note" value={reviewText} onChange={(event) => setReviewText(event.target.value)} maxLength={500} /><div><button className="quiet-button" onClick={() => setReviewOpen(false)}>Cancel</button><button className="submit-button" onClick={saveReview}>SAVE LOCAL NOTE</button></div></div>}
          <button className="reveal-link" onClick={reveal}>Reveal the curated connection</button>
        </div>}

        {progress.finished && <section className={`reveal-panel footnote-reveal ${tierClass(progress.earnedTiers)}`} aria-label="Connection result"><div className="result-scene footnote-scene" aria-hidden="true"><span>✦</span><span>✧</span><span>✦</span></div><div className="reveal-head"><span className="pixel-sparkle" aria-hidden="true">✦</span><div><p>DAILY FOOTNOTE · {formatPoints(progress.score)}/9 PTS</p><h3>{accepted ? 'A shared fact, verified.' : 'Today’s connection'}</h3></div></div>
          <p className="result-summary">{matchedConnection?.explanation ?? 'A few carefully sourced clues share a connection. Read the facts below and compare them.'}</p>
          <div className="fact-list">{puzzle.clues.map((clue) => <p className="matched-fact" key={clue.name}><b>{clue.name}:</b> {clue.fact} <a href={clue.source} target="_blank" rel="noreferrer" onClick={() => onSound('link')}>Source ↗</a></p>)}</div>
          {matchedConnection?.sources?.length ? <div className="fact-list" aria-label="Connection sources">{matchedConnection.sources.map((source) => <p className="matched-fact" key={source}><a href={source} target="_blank" rel="noreferrer" onClick={() => onSound('link')}>Connection source ↗</a></p>)}</div> : null}
          <p className="tier-award"><b>{tierNames(progress.earnedTiers)}</b> · {progress.scoringVersion === 2 ? `${formatPoints(progress.baseScore ?? progress.score)} base + ${formatPoints(progress.bonusScore ?? 0)} bonus` : 'Legacy score preserved'}. Editorial rarity is estimated from distinct verified connections; aliases do not count separately. Hints and reveals earn no rarity bonus.</p>
          <p className="result-summary">{formatPoints(progress.score)} points · {streak} day streak</p><button className="share-button" onClick={share}>SHARE SPOILER-FREE SCORE</button>
        </section>}
      </section>
    </section>
  </main>;
}
