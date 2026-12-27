import { useEffect, useMemo, useRef, useState } from 'react';
        import { dailyGameStreak, loadDailyGameProgress, saveDailyGameProgress } from '../../lib/daily-game-progress';
import { advanceDailyFlow, beginDailyFlow, loadDailyFlow, lockDailyRound, saveDailyFlow, showDailyPrompt, type DailyFlow } from '../../lib/daily-flow';
import { formatPoints, rarityMultiplier, tierClass, type RarityTier } from '../../lib/rarity';
import { cueTierReveal, StartCountdown, useAnimatedScore, useFeedbackWindow } from '../../lib/daily-feedback';
import type { UiSound } from '../../lib/ui-sounds';
import { Countdown, useQuestionClock } from '../../lib/use-question-clock';
import { useFixedChallengeViewport } from '../../lib/use-fixed-challenge-viewport';
import { attemptOutcome } from '../../lib/attempt-outcome';
import { connectionForGuess, footnotePromptsForDate, footnotePuzzleForDate, type FootnoteConnection, type FootnotePuzzle } from './rules';

type FootnoteRound = { guess: string; attempted: boolean; finished: boolean; hintUsed?: boolean; score: number; base: number; bonus: number; tier?: RarityTier; connectionIndex?: number };
type FootnoteRun = { rounds: FootnoteRound[]; legacyScore?: number; legacyGuess?: string; legacyFinished?: boolean };
const STORAGE_KEY = 'daily-puzzle-hub.footnote.daily.v2';
const FLOW_KEY = 'daily-puzzle-hub.footnote.flow.v2';
const emptyRound = (): FootnoteRound => ({ guess: '', attempted: false, finished: false, score: 0, base: 0, bonus: 0 });
const emptyRun = (): FootnoteRun => ({ rounds: [emptyRound(), emptyRound(), emptyRound()] });

const editorialConnectionTiers: Record<string, RarityTier[]> = {
  'reverse-spin': ['special', 'common'],
  'echo-location': ['uncommon', 'common'],
  'botanical-fruit': ['deep-cut', 'uncommon'],
  'world-heritage': ['common', 'rare'],
  'city-metros': ['common', 'deep-cut'],
  pollinators: ['uncommon', 'common'],
  'three-rivers': ['uncommon', 'deep-cut'],
  'disney-animation': ['common', 'uncommon'],
  'maps-and-navigation': ['common', 'uncommon'],
  'eating-utensils': ['common', 'uncommon'],
};

export function tierForConnection(connection: FootnoteConnection, index: number, puzzle: FootnotePuzzle): RarityTier {
  if (connection.special) return 'special';
  if (connection.tier) return connection.tier;
  return editorialConnectionTiers[puzzle.id]?.[index] ?? 'common';
}

export default function FootnoteGame({ date, onSound }: { date: string; onSound: (sound: UiSound) => void }) {
  const prompts = useMemo(() => footnotePromptsForDate(date), [date]);
  const [runs, setRuns] = useState(() => {
    const saved = loadDailyGameProgress<FootnoteRun>(STORAGE_KEY);
    const legacy = loadDailyGameProgress<{ score?: number; guess?: string; finished?: boolean }>('daily-puzzle-hub.footnote.v1');
    if (legacy[date] && !saved[date]) saved[date] = { ...emptyRun(), legacyScore: legacy[date].score ?? 0, legacyGuess: legacy[date].guess ?? '', legacyFinished: Boolean(legacy[date].finished) };
    return saved;
  });
  const run = runs[date] ?? emptyRun();
  const flowStore = loadDailyFlow(FLOW_KEY);
  const savedFlow = flowStore[date];
  const [flow, setFlow] = useState<DailyFlow>(() => savedFlow ?? (run.rounds.some((round) => round.attempted) ? { phase: run.rounds.every((round) => round.finished) ? 'complete' : 'running', roundIndex: run.rounds.filter((round) => round.finished).length, deadlineAt: Date.now() + 60_000 } : { phase: 'ready', roundIndex: 0 }));
  const feedback = useFeedbackWindow(flow);
  useFixedChallengeViewport(flow.phase === 'countdown' || flow.phase === 'running' || flow.phase === 'feedback');
  const index = Math.min(flow.roundIndex, 2);
  const puzzle = prompts[index];
  const progress = run.rounds[index] ?? emptyRound();
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [attemptNotice, setAttemptNotice] = useState('');
  const [resultPage, setResultPage] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const scoredRoundRef = useRef('');
  const draft = drafts[`${date}:${index}`] ?? progress.guess;
  const score = run.rounds.reduce((sum, item) => sum + item.score, 0);
  const displayScore = useAnimatedScore(flow.phase === 'feedback' && !feedback.visible ? score - progress.score : score);
  const streak = dailyGameStreak(runs, date, (entry) => entry.rounds?.every((round) => round.finished) ?? false);
  const matched = progress.connectionIndex === undefined ? undefined : puzzle.connections[progress.connectionIndex];
  const seconds = useQuestionClock(flow.deadlineAt, flow.phase !== 'running', () => submit(true));

  useEffect(() => { saveDailyGameProgress(STORAGE_KEY, runs); }, [runs]);
  useEffect(() => { saveDailyFlow(FLOW_KEY, { ...loadDailyFlow(FLOW_KEY), [date]: flow }); }, [date, flow]);
  useEffect(() => {
    if (flow.phase !== 'feedback' && flow.phase !== 'countdown') return;
    const until = flow.phase === 'feedback' ? flow.transitionUntil : flow.countdownUntil;
    const timer = window.setTimeout(() => setFlow((current) => current.phase === 'feedback' ? advanceDailyFlow(current, Date.now()) : showDailyPrompt(current, Date.now())), Math.max(0, (until ?? Date.now()) - Date.now()));
    return () => window.clearTimeout(timer);
  }, [flow]);

  function updateDraft(value: string) {
    setAttemptNotice('');
    setDrafts((current) => ({ ...current, [`${date}:${index}`]: value }));
    setRuns((current) => { const currentRun = current[date] ?? emptyRun(); const rounds = [...currentRun.rounds]; rounds[index] = { ...rounds[index], guess: value }; return { ...current, [date]: { ...currentRun, rounds } }; });
  }
  function start() { if (flow.phase === 'ready') { setFlow(beginDailyFlow(flow, Date.now())); onSound('select'); } }
  function showHint() {
    if (progress.hintUsed || flow.phase !== 'running') return;
    setRuns((current) => { const currentRun = current[date] ?? emptyRun(); const rounds = [...currentRun.rounds]; rounds[index] = { ...rounds[index], hintUsed: true }; return { ...current, [date]: { ...currentRun, rounds } }; });
    onSound('select');
  }
  function scoreGuess(value: string, timedOut = false) {
    const connection = value.trim() ? connectionForGuess(value, puzzle) : undefined;
    const expired = timedOut || (flow.deadlineAt !== undefined && Date.now() >= flow.deadlineAt);
    const outcome = attemptOutcome({ running: flow.phase === 'running', locked: progress.attempted, valid: Boolean(connection), expired });
    if (outcome === 'ignore') return;
    if (outcome === 'retry') {
      setAttemptNotice('Not accepted — try again.');
      inputRef.current?.focus({ preventScroll: true });
      return;
    }
    const roundKey = `${date}:${index}`;
    if (scoredRoundRef.current === roundKey) return;
    scoredRoundRef.current = roundKey;
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    const connectionIndex = connection ? puzzle.connections.indexOf(connection) : undefined;
    const tier = connection && !progress.hintUsed ? tierForConnection(connection, connectionIndex ?? 0, puzzle) : undefined;
    const base = connection ? 1 : 0;
    const score = connection ? tier ? rarityMultiplier[tier] : 1 : 0;
    const round: FootnoteRound = { guess: value.trim(), attempted: true, finished: true, hintUsed: progress.hintUsed, base, score, bonus: score - base, tier, connectionIndex };
    setAttemptNotice('');
    setRuns((current) => { const currentRun = current[date] ?? emptyRun(); const rounds = [...currentRun.rounds]; rounds[index] = round; return { ...current, [date]: { ...currentRun, rounds } }; });
    setFlow((current) => lockDailyRound(current, Date.now()));
    onSound('select');
    if (tier) cueTierReveal(onSound, tier);
    else window.setTimeout(() => onSound('incorrect'), 350);
    if (index === 2) window.setTimeout(() => onSound('complete'), 2050);
  }
  function submit(timedOut = false) { scoreGuess(draft, timedOut); }
  const accepted = Boolean(matched);
  const promptRevealed = flow.phase === 'running' || flow.phase === 'feedback' || flow.phase === 'complete';
  const alternatives = flow.phase === 'complete' ? prompts.flatMap((prompt, promptIndex) => prompt.connections.filter((_, connectionIndex) => connectionIndex !== run.rounds[promptIndex]?.connectionIndex).slice(0, 1).map((connection) => ({ prompt, connection }))) : [];
  const resultPageCount = 1 + run.rounds.length + alternatives.length;
  const shareText = `FOOTNOTE · ${date}\n${formatPoints(score)}/9 points\n${run.rounds.map((round, i) => `${i + 1}: ${formatPoints(round.score)} pts${round.tier ? ` (${round.tier})` : ''}`).join('\n')}\n${streak} day streak`;

  return <main id="main" data-phase={flow.phase} className={`main-layout single-game-layout footnote-play-shell ${flow.phase === 'countdown' || flow.phase === 'running' || flow.phase === 'feedback' ? 'active-flow' : ''}`}>
    <div className="archive-atmosphere" aria-hidden="true"><span className="archive-arch"/><span className="archive-shelf shelf-left"/><span className="archive-shelf shelf-right"/><span className="archive-dust"/></div>
    <section className="game-column">
      <div className="game-heading"><div><p className="eyebrow">DAILY ARCHIVE QUEST</p><h1>Footnote</h1></div><div className="daily-stats"><b>{formatPoints(displayScore)}</b> / 9 points <span className="stat-dot">·</span><b>{streak}</b> day streak</div></div>
      <div className={`scene-window archive-scene-window archive-phase-${flow.phase} ${flow.phase === 'feedback' && feedback.visible ? accepted ? 'archive-linked' : 'archive-missed' : ''}`} aria-hidden="true">
        <div className="archive-desk-light" />
        <div className="archive-folios">
          {[0, 1, 2].map((page) => <div className={`archive-folio archive-folio-${page + 1}`} key={page}>
            <span className="archive-folio-tab">FILE 0{page + 1}</span>
            <i /><i /><i />
            <b aria-hidden="true">{page === 0 ? '⌑' : page === 1 ? '⌁' : '⌘'}</b>
          </div>)}
        </div>
        <svg className="archive-thread" viewBox="0 0 600 90" preserveAspectRatio="none" aria-hidden="true">
          <path d="M80 60 C155 12 190 76 260 45 S370 18 420 50 S500 72 535 30" />
          <circle cx="80" cy="60" r="5"/><circle cx="260" cy="45" r="5"/><circle cx="535" cy="30" r="5"/>
        </svg>
        {flow.phase === 'feedback' && feedback.visible && <div className={`archive-stamp ${accepted ? 'earned' : 'missed'}`}>
          <b>{accepted ? (progress.tier ? tierLabel(progress.tier) : 'Common') : 'KEEP SEARCHING'}</b>
          {accepted && <span>+{formatPoints(progress.score)} PTS</span>}
        </div>}
      </div>
      <section className={`question-card footnote-card ${flow.phase === 'countdown' ? 'countdown-state' : flow.phase === 'feedback' ? 'feedback-state' : ''}`} aria-label={promptRevealed ? `Footnote question ${index + 1}` : 'Footnote daily archive'}>
        <div className="question-topline"><span className="category-label">{promptRevealed ? `QUESTION ${index + 1} / 3 · THREE CLUES` : 'DAILY ARCHIVE'}</span><span className="progress-label">{flow.phase === 'countdown' ? 'GET READY' : flow.phase === 'running' && seconds !== undefined ? <Countdown seconds={seconds} /> : flow.phase === 'ready' ? 'READY' : flow.phase === 'feedback' && !feedback.visible ? 'SCORE LOCKED' : `${formatPoints(score)} PTS`}</span></div>
        {flow.phase === 'countdown' && <StartCountdown seconds={feedback.secondsUntilPrompt} />}
        {flow.phase === 'feedback' && !feedback.visible && <div className="scoring-anticipation" role="status">Answer locked · checking the verified connection…</div>}
        {flow.phase === 'feedback' && feedback.visible && <div className={`compact-result chain-feedback ${accepted ? 'success' : 'miss'} ${tierClass(progress.tier ? [progress.tier] : [])}`} role="status"><div className="result-scene footnote-scene" aria-hidden="true"><span>✦</span><span>✧</span><span>◆</span></div><strong>{accepted ? `${progress.tier ? tierLabel(progress.tier) : 'Common'} · ${formatPoints(progress.score)} points` : '0 points · no verified connection'}</strong><p>{accepted ? `${progress.base} base + ${formatPoints(progress.bonus)} bonus. ${matched?.explanation}` : 'Your entry did not match a verified connection.'}</p>{index < 2 && <small>Next question in {feedback.secondsUntilAdvance} {feedback.secondsUntilAdvance === 1 ? 'second' : 'seconds'}.</small>}</div>}

        {promptRevealed && <div className="domino-progress" aria-label={`Question ${index + 1} of 3`}>{run.rounds.map((round, i) => <span className={round.finished && (i !== index || feedback.visible) ? 'done' : i === index ? 'current' : ''} key={i}>{i + 1}</span>)}</div>}
        {promptRevealed && <><h2 id="footnote-title">{puzzle.title}</h2><p className="question-prompt">Name any meaningful thing all three have in common.</p>
        <div className="footnote-clues">{puzzle.clues.map((clue, clueIndex) => <article className="footnote-clue" key={`${puzzle.id}:${clue.name}`} style={{ animationDelay: `${clueIndex * 90}ms` }}><span className="clue-number">0{clueIndex + 1}</span><div><h3>{clue.name}</h3><p>{clue.detail}</p></div><span className="clue-mark" aria-hidden="true">✦</span></article>)}</div></>}
        {flow.phase === 'ready' && <button className="start-challenge-button" onClick={start}>OPEN THE ARCHIVE <span aria-hidden="true">→</span></button>}
        {flow.phase === 'running' && <><form className="footnote-form" onSubmit={(event) => { event.preventDefault(); submit(); }}><label htmlFor="connection-answer">Your connection</label><input ref={inputRef} id="connection-answer" value={draft} aria-invalid={Boolean(attemptNotice)} aria-describedby="footnote-attempt-status" onChange={(event) => updateDraft(event.target.value)} maxLength={100} placeholder="Enter a word or short phrase" autoComplete="off" autoCorrect="off" autoCapitalize="off" enterKeyHint="done" /><button className="submit-button" type="submit" disabled={!draft.trim()}>SUBMIT CONNECTION</button></form><p id="footnote-attempt-status" className="domino-attempt-notice" role="status" aria-live="polite">{attemptNotice || '\u00a0'}</p><button className="hint-action" onClick={showHint} disabled={Boolean(progress.hintUsed)}>GET A HINT · NO TIER BONUS</button>{progress.hintUsed && <p className="hint-card" role="note">{puzzle.hint}</p>}</>}
        {flow.phase === 'feedback' && !feedback.visible && <div className="scoring-anticipation" role="status">Answer locked · checking the connection…</div>}
        {flow.phase === 'feedback' && feedback.visible && <div className={`chain-feedback ${accepted ? 'success' : 'miss'} ${tierClass(progress.tier ? [progress.tier] : [])}`} role="status"><div className="result-scene footnote-scene" aria-hidden="true"><span>✦</span><span>✧</span><span>◆</span></div><strong>{accepted ? `${matched?.special ? 'Special' : progress.tier ? tierLabel(progress.tier) : ''} · ${formatPoints(progress.score)} points` : '0 points · connection not found'}</strong><p>{accepted ? `${progress.base} base + ${formatPoints(progress.bonus)} bonus. ${matched?.explanation}` : 'Your entry did not match a verified connection.'}</p><small>Next question in {feedback.secondsUntilAdvance} {feedback.secondsUntilAdvance === 1 ? 'second' : 'seconds'}.</small></div>}
        {flow.phase === 'complete' && <section className="reveal-panel footnote-reveal result-review footnote-result-review" aria-label="Daily archive score and discovery review">
          <header className="result-review-heading"><div><p>DAILY ARCHIVE QUEST</p><h3>{resultPage === 0 ? 'Daily scorecard' : resultPage <= 3 ? `Question ${resultPage} total` : `Verified connection ${resultPage - 3}`}</h3></div><div className="result-review-actions">{resultPage === 0 && <button type="button" className="result-review-share" onClick={() => void navigator.clipboard?.writeText(shareText)}>SHARE SCORE</button>}<span className="result-page-count">{resultPage + 1} / {resultPageCount}</span></div></header>
          <div className="result-review-content">
            {resultPage === 0 ? <div className="review-daily-total"><span>DAILY TOTAL · 3 QUESTIONS</span><strong>{formatPoints(score)} / 9 points</strong><small>{streak} day streak · Tier trail: {run.rounds.map((round) => round.tier ? tierLabel(round.tier) : 'No bonus').join(' → ')}</small></div> : resultPage <= 3 ? (() => { const round = run.rounds[resultPage - 1]; const answer = round.connectionIndex === undefined ? undefined : prompts[resultPage - 1].connections[round.connectionIndex]; return <div className="review-score-component"><strong>{answer ? `Verified connection: ${answer.explanation}` : 'No verified connection'}</strong><b>{formatPoints(round.score)} points · {round.tier ? tierLabel(round.tier) : 'No rarity bonus'}</b><p>{formatPoints(round.base)} base + {formatPoints(round.bonus)} bonus{round.hintUsed ? ' · hint used' : ''}.</p>{answer?.sources?.[0] && <a href={answer.sources[0]} target="_blank" rel="noreferrer" onClick={() => onSound('link')}>Fact source ↗</a>}</div>; })() : (() => { const item = alternatives[resultPage - 4]; return item ? <p className="review-alternative-fact"><b>{item.prompt.title}:</b> {item.connection.explanation}{item.connection.sources?.[0] && <> <a href={item.connection.sources[0]} target="_blank" rel="noreferrer" onClick={() => onSound('link')}>Source ↗</a></>}</p> : null; })()}
          </div>
          <nav className="result-review-nav" aria-label="Footnote scorecard pages"><button type="button" onClick={() => setResultPage((page) => Math.max(0, page - 1))} disabled={resultPage === 0}>Previous</button><span>Page {resultPage + 1} of {resultPageCount}</span><button type="button" onClick={() => setResultPage((page) => Math.min(resultPageCount - 1, page + 1))} disabled={resultPage >= resultPageCount - 1}>Next</button></nav>
        </section>}
        {promptRevealed && run.legacyScore !== undefined && <div className="legacy-note"><p>Previous result preserved: {run.legacyScore}/9{run.legacyFinished ? ' · finished' : ''}.</p>{run.legacyGuess && <p>Your saved answer: {run.legacyGuess}. {connectionForGuess(run.legacyGuess, footnotePuzzleForDate(date))?.explanation}</p>}</div>}
      </section>
    </section>
  </main>;
}

function tierLabel(tier: RarityTier): string { return tier === 'deep-cut' ? 'Deep Cut' : tier[0].toUpperCase() + tier.slice(1); }
