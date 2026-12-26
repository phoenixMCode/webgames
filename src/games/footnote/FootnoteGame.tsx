import { useEffect, useState } from 'react';
import { dailyGameStreak, loadDailyGameProgress, saveDailyGameProgress } from '../../lib/daily-game-progress';
import { canonicalizeConnectionInput, connectionForGuess, footnotePuzzleForDate } from './rules';
import { emptyFootnoteDay, reconcileFootnoteProgress, type FootnoteDay } from './progress';
import type { UiSound } from '../../lib/ui-sounds';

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
  const [inputMessage, setInputMessage] = useState('');
  const progress = days[date] ?? emptyFootnoteDay();
  const streak = dailyGameStreak(days, date, (entry) => entry.finished);
  const matchedConnection = connectionForGuess(progress.guess, puzzle);
  const accepted = progress.finished && progress.score > 0 && Boolean(matchedConnection);

  useEffect(() => { saveDailyGameProgress(STORAGE_KEY, days); }, [days]);
  function update(change: Partial<FootnoteDay>) {
    setDays((current) => ({ ...current, [date]: { ...(current[date] ?? emptyFootnoteDay()), ...change } }));
  }

  function submitGuess(event: React.FormEvent) {
    event.preventDefault();
    const value = guess.trim();
    if (!value || progress.attempted || progress.finished) return;
    const matches = Boolean(connectionForGuess(value, puzzle));
    update({ guess: value, attempted: true, finished: matches, score: matches ? progress.hintUsed ? 2 : 3 : 0 });
    setNotice(matches ? 'Connection found.' : 'That wording is not in today’s verified set. Save it as a local review note or reveal the curated connection.');
    onSound(matches ? 'correct' : 'incorrect');
    if (matches) window.setTimeout(() => onSound('complete'), 220);
  }

  function commitGuess(value: string) {
    const canonical = canonicalizeConnectionInput(value, puzzle);
    if (canonical) {
      setGuess(canonical);
      setInputMessage('');
    } else if (value.trim()) {
      setInputMessage('No verified connection matches yet. Your text was kept.');
    }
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
    update({ finished: true, score: progress.attempted ? 0 : 1 });
    setNotice(progress.attempted ? 'The curated connection is revealed. Your scored guess remains 0.' : 'Connection revealed for 1 point.');
    onSound('complete');
  }

  const scoreCard = `FOOTNOTE · ${date}\n${progress.score}/3 points\n${streak} day streak`;
  async function share() { try { await navigator.clipboard.writeText(scoreCard); } catch { /* clipboard can be unavailable */ } }

  return <main id="main" className="main-layout single-game-layout">
    <section className="game-column">
      <div className="game-heading"><div><p className="eyebrow">DAILY CONNECTION</p><h1>Footnote</h1></div><div className="daily-stats"><b>{progress.score}</b> / 3 points <span className="stat-dot">·</span><b>{streak}</b> day streak</div></div>
      <section className="question-card footnote-card" aria-labelledby="footnote-title">
        <div className="question-topline"><span className="category-label">THREE CLUES · ONE CONNECTION</span><span className="progress-label">DAILY PUZZLE</span></div>
        <h2 id="footnote-title">{puzzle.title}</h2>
        <p className="question-prompt">Find one surprising, source-backed fact shared by all three clues. Use your own words or a listed equivalent.</p>
        <div className="footnote-clues">{puzzle.clues.map((clue, index) => <article className="footnote-clue" key={clue.name} style={{ animationDelay: `${index * 90}ms` }}>
          <span className="clue-number">0{index + 1}</span><div><h3>{clue.name}</h3><p>{clue.detail}</p></div><img src={`/assets/collector/symbols/${clue.name.toLowerCase() === 'uranus' ? 'uranus' : clue.name.toLowerCase() === 'pluto' ? 'neptune' : 'venus'}.png`} alt="" />
        </article>)}</div>

        {progress.hintUsed && !progress.finished && <p className="hint-card"><img src="/assets/collector/symbols/lightbulb.png" alt="" />{puzzle.hint}</p>}
        {!progress.attempted && !progress.finished && <form className="footnote-form" onSubmit={submitGuess}>
          <label htmlFor="connection-answer">Your connection</label><input id="connection-answer" value={guess} onChange={(event) => { setGuess(event.target.value); setInputMessage(''); }} onBlur={(event) => commitGuess(event.currentTarget.value)} onKeyDown={(event) => { if (event.key === 'Enter' && !event.nativeEvent.isComposing) { event.preventDefault(); commitGuess(event.currentTarget.value); } }} aria-invalid={Boolean(inputMessage)} aria-describedby={inputMessage ? 'connection-answer-help' : undefined} maxLength={100} placeholder="What connects all three?" autoComplete="off" autoCorrect="off" autoCapitalize="off" enterKeyHint="done" />
          <small id="connection-answer-help" className="answer-explanation" aria-live="polite">{inputMessage}</small>
          <div className="footnote-actions"><button type="button" className="quiet-button" onClick={() => { update({ hintUsed: true }); onSound('select'); }} disabled={progress.hintUsed}>GET A HINT · 2 PTS IF SOLVED</button><button type="submit" className="submit-button" disabled={!guess.trim()}>SUBMIT CONNECTION <span aria-hidden="true">→</span></button></div>
        </form>}

        {notice && <p className={`feedback-banner ${accepted ? 'success' : 'partial'}`} role="status" aria-live="polite">{notice}</p>}
        {progress.attempted && !progress.finished && <div className="review-panel">
          {!reviewOpen && !progress.reviewSaved && <button className="quiet-button" onClick={() => setReviewOpen(true)}>Save this idea for local review</button>}
          {progress.reviewSaved && <p>Your note is saved locally. No review service is connected.</p>}
          {reviewOpen && <div className="review-form"><label htmlFor="review-note">Why might it connect? (optional)</label><textarea id="review-note" value={reviewText} onChange={(event) => setReviewText(event.target.value)} maxLength={500} /><div><button className="quiet-button" onClick={() => setReviewOpen(false)}>Cancel</button><button className="submit-button" onClick={saveReview}>SAVE LOCAL NOTE</button></div></div>}
          <button className="reveal-link" onClick={reveal}>Reveal the curated connection</button>
        </div>}

        {progress.finished && <section className="reveal-panel footnote-reveal" aria-label="Connection result"><div className="reveal-head"><span className="pixel-sparkle" aria-hidden="true">✦</span><div><p>DAILY FOOTNOTE · {progress.score}/3</p><h3>{accepted ? 'A shared fact, verified.' : 'Today’s connection'}</h3></div></div>
          <p className="result-summary">{matchedConnection?.explanation ?? 'A few carefully sourced clues share a connection. Read the facts below and compare them.'}</p>
          <div className="fact-list">{puzzle.clues.map((clue) => <p className="matched-fact" key={clue.name}><b>{clue.name}:</b> {clue.fact} <a href={clue.source} target="_blank" rel="noreferrer" onClick={() => onSound('link')}>Source ↗</a></p>)}</div>
          <p className="result-summary">{progress.score} points · {streak} day streak</p><button className="share-button" onClick={share}>SHARE SPOILER-FREE SCORE</button>
        </section>}
      </section>
    </section>
  </main>;
}
