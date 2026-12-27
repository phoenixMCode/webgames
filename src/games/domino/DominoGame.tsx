import { useEffect, useMemo, useRef, useState } from 'react';
        import { dailyGameStreak, loadDailyGameProgress, saveDailyGameProgress } from '../../lib/daily-game-progress';
import { advanceDailyFlow, beginDailyFlow, loadDailyFlow, lockDailyRound, saveDailyFlow, showDailyPrompt, type DailyFlow } from '../../lib/daily-flow';
import { formatPoints, rarityMultiplier, tierClass, type RarityTier } from '../../lib/rarity';
import { cueTierReveal, StartCountdown, useAnimatedScore, useFeedbackWindow } from '../../lib/daily-feedback';
import type { UiSound } from '../../lib/ui-sounds';
import { Countdown, useQuestionClock } from '../../lib/use-question-clock';
import { useFixedChallengeViewport } from '../../lib/use-fixed-challenge-viewport';
import { attemptOutcome } from '../../lib/attempt-outcome';
import { chainAlternativeRoutes, chainAnswers, chainLetter, chainPool, chainPuzzleForDate, chainResolve, chainStarts, type ChainAnswer } from './chain';
import { dominoNode } from './rules';

type ChainRound = { answerId?: string; draft: string; fallbackAnchor?: string; scored: boolean; score: number; base: number; bonus: number; tier?: RarityTier };
type ChainDay = { rounds: ChainRound[]; legacyScore?: number; legacyRoute?: string[] };
const STORAGE_KEY = 'daily-puzzle-hub.domino.chain.v2';
const FLOW_KEY = 'daily-puzzle-hub.domino.flow.v2';
const emptyRound = (): ChainRound => ({ draft: '', scored: false, score: 0, base: 0, bonus: 0 });
const emptyDay = (): ChainDay => ({ rounds: [emptyRound(), emptyRound(), emptyRound()] });

export default function DominoGame({ date, onSound }: { date: string; onSound: (sound: UiSound) => void }) {
  const puzzle = useMemo(() => chainPuzzleForDate(date), [date]);
  const [days, setDays] = useState(() => {
    const saved = loadDailyGameProgress<ChainDay>(STORAGE_KEY);
    const legacy = loadDailyGameProgress<{ score?: number; routeIds?: string[] }>('daily-puzzle-hub.domino.v1');
    if (legacy[date] && !saved[date]) saved[date] = { ...emptyDay(), legacyScore: legacy[date].score ?? 0, legacyRoute: legacy[date].routeIds ?? [] };
    return saved;
  });
  const progress = days[date] ?? emptyDay();
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [attemptNotice, setAttemptNotice] = useState('');
  const [resultPage, setResultPage] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const scoredRoundRef = useRef('');
  const submissions = progress.rounds.map((round) => round.scored);
  const flowStore = loadDailyFlow(FLOW_KEY);
  const savedFlow = flowStore[date];
  const [flow, setFlow] = useState<DailyFlow>(() => savedFlow ?? (submissions.some(Boolean) ? { phase: submissions.every(Boolean) ? 'complete' : 'running', roundIndex: submissions.filter(Boolean).length, deadlineAt: Date.now() + 60_000 } : { phase: 'ready', roundIndex: 0 }));
  const feedback = useFeedbackWindow(flow);
  useFixedChallengeViewport(flow.phase === 'countdown' || flow.phase === 'running' || flow.phase === 'feedback');
  const index = Math.min(flow.roundIndex, 2);
  const active = progress.rounds[index] ?? emptyRound();
  const score = progress.rounds.reduce((sum, round) => sum + round.score, 0);
  const displayScore = useAnimatedScore(flow.phase === 'feedback' && !feedback.visible ? score - active.score : score);
  const streak = dailyGameStreak(days, date, (entry) => entry.rounds?.every((round) => round.scored) ?? false);
  const anchor = index === 0 ? puzzle.startAnchor : (progress.rounds[index - 1]?.answerId ? findAnswer(progress.rounds[index - 1].answerId!)?.canonical : progress.rounds[index - 1]?.fallbackAnchor) ?? puzzle.startAnchor;
  const requiredLetter = chainLetter(anchor);
  const nextCategory = index < 2 ? puzzle.categories[index + 1] : undefined;
  const minimumChoices = puzzle.bankVersion === 'geonames-v1' ? 5 : 1;
  const usedIds = progress.rounds.flatMap((round) => round.answerId ? [round.answerId] : []);
  const candidates = chainPool(puzzle.categories[index], requiredLetter, nextCategory, usedIds, index === 0 ? puzzle.categories[2] : undefined, minimumChoices, index === 0 && puzzle.bankVersion === 'geonames-v1' ? 5 : 1, puzzle.bankVersion);
  const fieldValue = drafts[`${date}:${index}`] ?? active.draft;

  useEffect(() => { saveDailyGameProgress(STORAGE_KEY, days); }, [days]);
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
    setDays((current) => {
      const day = current[date] ?? emptyDay();
      const rounds = [...day.rounds]; rounds[index] = { ...rounds[index], draft: value };
      return { ...current, [date]: { ...day, rounds } };
    });
  }
  function start() {
    if (flow.phase !== 'ready') return;
    setFlow(beginDailyFlow(flow, Date.now())); onSound('select');
  }
  function commit(value: string) {
    if (!value.trim() || flow.phase !== 'running') return;
    const result = chainResolve(value, puzzle.categories[index], requiredLetter, nextCategory, usedIds, index === 0 ? puzzle.categories[2] : undefined, minimumChoices, index === 0 && puzzle.bankVersion === 'geonames-v1' ? 5 : 1, puzzle.bankVersion);
    if (result.answer) { updateDraft(result.answer.canonical); onSound(value.trim() === result.answer.canonical ? 'select' : 'select'); }
    else { updateDraft(value); }
  }
  function submit(timedOut = false) {
    const result = chainResolve(fieldValue, puzzle.categories[index], requiredLetter, nextCategory, usedIds, index === 0 ? puzzle.categories[2] : undefined, minimumChoices, index === 0 && puzzle.bankVersion === 'geonames-v1' ? 5 : 1, puzzle.bankVersion);
    const expired = timedOut || (flow.deadlineAt !== undefined && Date.now() >= flow.deadlineAt);
    const outcome = attemptOutcome({ running: flow.phase === 'running', locked: Boolean(progress.rounds[index]?.scored), valid: Boolean(result.answer), expired });
    if (outcome === 'ignore') return;
    if (outcome === 'retry') {
      setAttemptNotice('Not accepted — try again.');
      inputRef.current?.focus({ preventScroll: true });
      return;
    }
    const roundKey = `${date}:${index}`;
    if (scoredRoundRef.current === roundKey) return;
    scoredRoundRef.current = roundKey;
    setAttemptNotice('');
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    const fallback = candidates[0]?.canonical ?? (index === 0 ? 'Riga' : 'Albania');
    const answer = result.answer;
    const tier: RarityTier | undefined = answer ? index === 2 && progress.rounds.slice(0, 2).every((round) => round.answerId) ? 'special' : answer.tier : undefined;
    const base = answer ? 1 : 0;
    const multiplier = tier ? rarityMultiplier[tier] : 1;
    const bonus = answer ? multiplier - 1 : 0;
    const round: ChainRound = { answerId: answer?.id, draft: answer?.canonical ?? fieldValue, fallbackAnchor: answer?.canonical ?? fallback, scored: true, base, bonus, score: base + bonus, tier };
    setDays((current) => {
      const day = current[date] ?? emptyDay(); const rounds = [...day.rounds]; rounds[index] = round;
      return { ...current, [date]: { ...day, rounds } };
    });
    setFlow((current) => lockDailyRound(current, Date.now()));
    onSound('select');
    if (tier) cueTierReveal(onSound, tier);
    else window.setTimeout(() => onSound('incorrect'), 350);
    if (index === 2) window.setTimeout(() => onSound('complete'), 2050);
  }
  const seconds = useQuestionClock(flow.deadlineAt, flow.phase !== 'running', () => submit(true));
  const accepted = active.scored && Boolean(active.answerId);
  const done = flow.phase === 'complete';
  const promptRevealed = flow.phase === 'running' || flow.phase === 'feedback' || done;
  const alternatives = done ? chainAlternativeRoutes(puzzle, progress.rounds.flatMap((round) => round.answerId ? [round.answerId] : []), 3) : [];
  const resultPageCount = 1 + progress.rounds.length + alternatives.length;
  const shareText = `DOMINO · ${date}\n${formatPoints(score)}/9 points\n${progress.rounds.map((round, i) => `${i + 1}: ${formatPoints(round.score)} pts${round.tier ? ` (${round.tier})` : ''}`).join('\n')}\n${streak} day streak`;

  return <main id="main" data-phase={flow.phase} className={`main-layout single-game-layout domino-play-shell ${flow.phase === 'countdown' || flow.phase === 'running' || flow.phase === 'feedback' ? 'active-flow' : ''}`}>
    <div className="domino-landscape" aria-hidden="true"><div className="domino-hills" /></div>
    <section className="game-column">
      <div className="game-heading"><div><p className="eyebrow">DAILY LETTER TRAIL</p><h1>Domino</h1></div><div className="daily-stats"><b>{formatPoints(displayScore)}</b> / 9 points <span className="stat-dot">·</span><b>{streak}</b> day streak</div></div>
      <div className={`scene-window domino-scene-window ${accepted && (flow.phase !== 'feedback' || feedback.visible) ? 'falling-now' : ''}`} aria-hidden="true"><i/><i/><i/><i/><i/></div>
      <section className={`question-card domino-card ${flow.phase === 'countdown' ? 'countdown-state' : flow.phase === 'feedback' ? 'feedback-state' : ''}`} aria-label={promptRevealed ? `Domino round ${index + 1}` : 'Domino daily chain'}>
        <div className="question-topline"><span className="category-label">{promptRevealed ? `ROUND ${index + 1} / 3 · ${puzzle.categories[index].toUpperCase()}` : 'DAILY CHAIN'}</span><span className="progress-label">{flow.phase === 'countdown' ? 'GET READY' : flow.phase === 'running' && seconds !== undefined ? <Countdown seconds={seconds} /> : flow.phase === 'ready' ? 'READY' : flow.phase === 'feedback' && !feedback.visible ? 'SCORE LOCKED' : `${formatPoints(score)} PTS`}</span></div>
        {flow.phase === 'countdown' && <StartCountdown seconds={feedback.secondsUntilPrompt} />}
        {flow.phase === 'feedback' && !feedback.visible && <div className="scoring-anticipation" role="status">Answer locked · revealing the trail score…</div>}
        {flow.phase === 'feedback' && feedback.visible && <div className={`compact-result chain-feedback ${accepted ? 'success' : 'miss'} ${tierClass(active.tier ? [active.tier] : [])}`} role="status"><div className="result-scene domino-scene" aria-hidden="true"><span>1</span><span>2</span><span>3</span><span>4</span><span>5</span></div><strong>{accepted ? `${active.tier ? tierLabel(active.tier) : 'Common'} · ${formatPoints(active.score)} points` : '0 points · no accepted answer'}</strong><p>{accepted ? `${active.base} base + ${formatPoints(active.bonus)} bonus. ${findAnswer(active.answerId!)?.canonical} becomes the next letter anchor.` : `No valid ${puzzle.categories[index]} answer was scored. The saved fallback anchor is ${active.fallbackAnchor}.`}</p>{index < 2 && <small>Next prompt in {feedback.secondsUntilAdvance} {feedback.secondsUntilAdvance === 1 ? 'second' : 'seconds'}.</small>}</div>}

        {promptRevealed && <div className="domino-progress" aria-label={`Round ${index + 1} of 3`}>{progress.rounds.map((round, i) => <span className={round.scored && (i !== index || feedback.visible) ? 'done' : i === index ? 'current' : ''} key={i}>{i + 1}</span>)}</div>}
        {promptRevealed && <><p className="chain-anchor-label">LAST LETTER</p><div className="required-letter" aria-live="polite">{requiredLetter || '—'}</div>
        <h2 id="domino-title">Name {categoryArticle(puzzle.categories[index])} {puzzle.categories[index]} beginning with {requiredLetter}</h2>
        <p className="question-prompt">Start from <b>{anchor}</b>. Your answer becomes the next anchor.</p></>}
        {flow.phase === 'ready' && <button className="start-challenge-button" onClick={start}>START CHAIN <span aria-hidden="true">→</span></button>}
        {flow.phase === 'running' && <><div className="chain-answer-row"><label htmlFor="chain-answer">Your {puzzle.categories[index]}</label><input ref={inputRef} id="chain-answer" value={fieldValue} aria-invalid={Boolean(attemptNotice)} aria-describedby="domino-attempt-status" onChange={(event) => updateDraft(event.target.value)} onBlur={(event) => commit(event.currentTarget.value)} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === 'Tab') { if (event.key === 'Enter') event.preventDefault(); commit(event.currentTarget.value); } }} autoComplete="off" autoCorrect="off" spellCheck={false} placeholder={`Starts with ${requiredLetter}`} enterKeyHint="done" /><button className="submit-button" onClick={() => submit()} disabled={!fieldValue.trim()}>LOCK ANSWER</button></div><p id="domino-attempt-status" className="domino-attempt-notice" role="status" aria-live="polite">{attemptNotice || '\u00a0'}</p></>}
        {flow.phase === 'feedback' && !feedback.visible && <div className="scoring-anticipation" role="status">Answer locked · checking the letter trail…</div>}
        {flow.phase === 'feedback' && feedback.visible && <div className={`chain-feedback ${accepted ? 'success' : 'miss'} ${tierClass(active.tier ? [active.tier] : [])}`} role="status"><div className="result-scene domino-scene" aria-hidden="true"><span>1</span><span>2</span><span>3</span><span>4</span><span>5</span></div><strong>{accepted ? `${active.tier ? tierLabel(active.tier) : ''} · ${formatPoints(active.score)} points` : '0 points · no valid answer'}</strong><p>{accepted ? `${active.base} base + ${formatPoints(active.bonus)} bonus. ${active.draft} ends with ${chainLetter(active.draft)}.` : `The saved fallback is ${active.fallbackAnchor}; the next letter is ${chainLetter(active.fallbackAnchor ?? '')}.`}</p>{accepted && active.answerId && <a href={findAnswer(active.answerId)?.source} target="_blank" rel="noreferrer" onClick={() => onSound('link')}>Entity source ↗</a>}<small>Next round in {feedback.secondsUntilAdvance} {feedback.secondsUntilAdvance === 1 ? 'second' : 'seconds'}.</small></div>}
        {done && <section className="reveal-panel domino-reveal result-review domino-result-review" aria-label="Daily chain score and discovery review">
          <header className="result-review-heading"><div><p>DAILY LETTER TRAIL</p><h3>{resultPage === 0 ? 'Daily scorecard' : resultPage <= 3 ? `Round ${resultPage} total` : `Verified route ${resultPage - 3}`}</h3></div><div className="result-review-actions">{resultPage === 0 && <button type="button" className="result-review-share" onClick={() => void navigator.clipboard?.writeText(shareText)}>SHARE SCORE</button>}<span className="result-page-count">{resultPage + 1} / {resultPageCount}</span></div></header>
          <div className="result-review-content">
            {resultPage === 0 ? <div className="review-daily-total"><span>DAILY TOTAL · 3 ROUNDS</span><strong>{formatPoints(score)} / 9 points</strong><small>{streak} day streak · Tier trail: {progress.rounds.map((round) => round.tier ? tierLabel(round.tier) : 'No bonus').join(' → ')}</small></div> : resultPage <= 3 ? (() => { const round = progress.rounds[resultPage - 1]; const answer = round.answerId ? findAnswer(round.answerId) : undefined; return <div className="review-score-component"><strong>{answer?.canonical ?? 'No accepted answer'}</strong><b>{formatPoints(round.score)} points · {round.tier ? tierLabel(round.tier) : 'No rarity bonus'}</b><p>{formatPoints(round.base)} base + {formatPoints(round.bonus)} bonus. {answer ? `This ${puzzle.categories[resultPage - 1]} ends with ${chainLetter(answer.canonical)}.` : `The saved fallback anchor was ${round.fallbackAnchor ?? 'used'}.`}</p>{answer && <a href={answer.source} target="_blank" rel="noreferrer" onClick={() => onSound('link')}>Entity source ↗</a>}</div>; })() : (() => { const route = alternatives[resultPage - 4]; return route ? <p className="review-alternative-fact"><b>Route {resultPage - 3}:</b> {route.map((answer, answerIndex) => <span key={answer.id}>{answerIndex > 0 ? ' → ' : ''}<a href={answer.source} target="_blank" rel="noreferrer" onClick={() => onSound('link')}>{answer.canonical}</a> ({chainStarts(answer.canonical)}→{chainLetter(answer.canonical)})</span>)}</p> : null; })()}
          </div>
          <nav className="result-review-nav" aria-label="Domino scorecard pages"><button type="button" onClick={() => setResultPage((page) => Math.max(0, page - 1))} disabled={resultPage === 0}>Previous</button><span>Page {resultPage + 1} of {resultPageCount}</span><button type="button" onClick={() => setResultPage((page) => Math.min(resultPageCount - 1, page + 1))} disabled={resultPage >= resultPageCount - 1}>Next</button></nav>
        </section>}
        {promptRevealed && progress.legacyScore !== undefined && <div className="legacy-note"><p>Previous route result preserved: {progress.legacyScore}/15.</p>{progress.legacyRoute?.length ? <p>{progress.legacyRoute.map((id) => dominoNode(id)?.name ?? id).join(' → ')}</p> : <p>No route stops were recorded.</p>}</div>}
      </section>
    </section>
  </main>;
}

function findAnswer(id: string): ChainAnswer | undefined { return Object.values(chainAnswers).flat().find((answer) => answer.id === id); }
function tierLabel(tier: RarityTier): string { return tier === 'deep-cut' ? 'Deep Cut' : tier[0].toUpperCase() + tier.slice(1); }
function categoryArticle(category: string): 'a' | 'an' { return /^[aeiou]/i.test(category) ? 'an' : 'a'; }
