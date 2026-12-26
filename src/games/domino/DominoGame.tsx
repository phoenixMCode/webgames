import { useEffect, useMemo, useState } from 'react';
import { dailyGameStreak, loadDailyGameProgress, saveDailyGameProgress } from '../../lib/daily-game-progress';
import { advanceDailyFlow, beginDailyFlow, loadDailyFlow, lockDailyRound, saveDailyFlow, type DailyFlow } from '../../lib/daily-flow';
import { formatPoints, rarityMultiplier, type RarityTier } from '../../lib/rarity';
import type { UiSound } from '../../lib/ui-sounds';
import { Countdown, useQuestionClock } from '../../lib/use-question-clock';
import { chainAnswers, chainLetter, chainPool, chainPuzzleForDate, chainResolve, type ChainAnswer } from './chain';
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
  const submissions = progress.rounds.map((round) => round.scored);
  const flowStore = loadDailyFlow(FLOW_KEY);
  const savedFlow = flowStore[date];
  const [flow, setFlow] = useState<DailyFlow>(() => savedFlow ?? (submissions.some(Boolean) ? { phase: submissions.every(Boolean) ? 'complete' : 'running', roundIndex: submissions.filter(Boolean).length, deadlineAt: Date.now() + 60_000 } : { phase: 'ready', roundIndex: 0 }));
  const index = Math.min(flow.roundIndex, 2);
  const active = progress.rounds[index] ?? emptyRound();
  const score = progress.rounds.reduce((sum, round) => sum + round.score, 0);
  const streak = dailyGameStreak(days, date, (entry) => entry.rounds?.every((round) => round.scored) ?? false);
  const anchor = index === 0 ? puzzle.startAnchor : (progress.rounds[index - 1]?.answerId ? findAnswer(progress.rounds[index - 1].answerId!)?.canonical : progress.rounds[index - 1]?.fallbackAnchor) ?? puzzle.startAnchor;
  const requiredLetter = chainLetter(anchor);
  const nextCategory = index < 2 ? puzzle.categories[index + 1] : undefined;
  const candidates = chainPool(puzzle.categories[index], requiredLetter, nextCategory, progress.rounds.flatMap((round) => round.answerId ? [round.answerId] : []), index === 0 ? puzzle.categories[2] : undefined);
  const fieldValue = drafts[`${date}:${index}`] ?? active.draft;

  useEffect(() => { saveDailyGameProgress(STORAGE_KEY, days); }, [days]);
  useEffect(() => { saveDailyFlow(FLOW_KEY, { ...loadDailyFlow(FLOW_KEY), [date]: flow }); }, [date, flow]);
  useEffect(() => {
    if (flow.phase !== 'feedback') return;
    const timer = window.setTimeout(() => setFlow((current) => advanceDailyFlow(current, Date.now())), Math.max(0, (flow.transitionUntil ?? Date.now()) - Date.now()));
    return () => window.clearTimeout(timer);
  }, [flow]);

  function updateDraft(value: string) {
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
    const result = chainResolve(value, puzzle.categories[index], requiredLetter, nextCategory, progress.rounds.flatMap((round) => round.answerId ? [round.answerId] : []), index === 0 ? puzzle.categories[2] : undefined);
    if (result.answer) { updateDraft(result.answer.canonical); onSound(value.trim() === result.answer.canonical ? 'select' : 'select'); }
    else { updateDraft(value); }
  }
  function submit() {
    if (flow.phase !== 'running' || progress.rounds[index]?.scored) return;
    const result = chainResolve(fieldValue, puzzle.categories[index], requiredLetter, nextCategory, progress.rounds.flatMap((round) => round.answerId ? [round.answerId] : []), index === 0 ? puzzle.categories[2] : undefined);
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
    onSound(answer ? 'correct' : 'incorrect');
  }
  const seconds = useQuestionClock(flow.deadlineAt, flow.phase !== 'running', () => submit());
  const accepted = active.scored && Boolean(active.answerId);
  const done = flow.phase === 'complete';
  const shareText = `DOMINO · ${date}\n${formatPoints(score)}/9 points\n${progress.rounds.map((round, i) => `${i + 1}: ${formatPoints(round.score)} pts${round.tier ? ` (${round.tier})` : ''}`).join('\n')}\n${streak} day streak`;

  return <main id="main" className="main-layout single-game-layout domino-play-shell">
    <div className="domino-landscape" aria-hidden="true"><div className="domino-hills" /><div className={`falling-dominoes ${accepted ? 'falling-now' : ''}`}><i/><i/><i/><i/><i/></div></div>
    <section className="game-column">
      <div className="game-heading"><div><p className="eyebrow">DAILY LETTER TRAIL</p><h1>Domino</h1></div><div className="daily-stats"><b>{formatPoints(score)}</b> / 9 points <span className="stat-dot">·</span><b>{streak}</b> day streak</div></div>
      <section className="question-card domino-card" aria-labelledby="domino-title">
        <div className="question-topline"><span className="category-label">ROUND {index + 1} / 3 · {puzzle.categories[index].toUpperCase()}</span><span className="progress-label">{flow.phase === 'running' && seconds !== undefined ? <Countdown seconds={seconds} /> : flow.phase === 'ready' ? 'READY' : `${formatPoints(score)} PTS`}</span></div>
        <div className="domino-progress" aria-label={`Round ${index + 1} of 3`}>{progress.rounds.map((round, i) => <span className={round.scored ? 'done' : i === index ? 'current' : ''} key={i}>{i + 1}</span>)}</div>
        <p className="chain-anchor-label">LAST LETTER</p><div className="required-letter" aria-live="polite">{requiredLetter || '—'}</div>
        <h2 id="domino-title">Name {categoryArticle(puzzle.categories[index])} {puzzle.categories[index]} beginning with {requiredLetter}</h2>
        <p className="question-prompt">Start from <b>{anchor}</b>. Your answer becomes the next anchor.</p>
        {flow.phase === 'ready' && <button className="start-challenge-button" onClick={start}>PLAY THE DAILY LETTER TRAIL <span aria-hidden="true">→</span></button>}
        {flow.phase === 'running' && <div className="chain-answer-row"><label htmlFor="chain-answer">Your {puzzle.categories[index]}</label><input id="chain-answer" value={fieldValue} onChange={(event) => updateDraft(event.target.value)} onBlur={(event) => commit(event.currentTarget.value)} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === 'Tab') { if (event.key === 'Enter') event.preventDefault(); commit(event.currentTarget.value); } }} autoComplete="off" autoCorrect="off" spellCheck={false} placeholder={`Starts with ${requiredLetter}`} enterKeyHint="done" /><button className="submit-button" onClick={() => submit()} disabled={!fieldValue.trim()}>LOCK ANSWER</button></div>}
        {flow.phase === 'feedback' && <div className={`chain-feedback ${accepted ? 'success' : 'miss'}`} role="status"><strong>{accepted ? `${active.tier ? tierLabel(active.tier) : ''} · ${formatPoints(active.score)} points` : '0 points · no valid answer'}</strong><p>{accepted ? `${active.base} base + ${formatPoints(active.bonus)} bonus. ${active.draft} ends with ${chainLetter(active.draft)}.` : `The saved fallback is ${active.fallbackAnchor}; the next letter is ${chainLetter(active.fallbackAnchor ?? '')}.`}</p>{accepted && active.answerId && <a href={findAnswer(active.answerId)?.source} target="_blank" rel="noreferrer" onClick={() => onSound('link')}>Entity source ↗</a>}<small>Next round is starting…</small></div>}
        {done && <section className="reveal-panel domino-reveal" aria-label="Daily chain result"><h3>Daily Letter Trail complete</h3><p className="result-summary">{formatPoints(score)} / 9 points · {streak} day streak</p>{progress.rounds.map((round, i) => <p className="chain-round-result" key={i}>Round {i + 1}: {round.answerId ? findAnswer(round.answerId)?.canonical : 'No accepted answer'} · {formatPoints(round.score)} points {round.tier ? `· ${tierLabel(round.tier)}` : ''}</p>)}<button className="share-button" onClick={() => void navigator.clipboard?.writeText(shareText)}>SHARE SPOILER-FREE SCORE</button></section>}
        {progress.legacyScore !== undefined && <div className="legacy-note"><p>Previous route result preserved: {progress.legacyScore}/15.</p>{progress.legacyRoute?.length ? <p>{progress.legacyRoute.map((id) => dominoNode(id)?.name ?? id).join(' → ')}</p> : <p>No route stops were recorded.</p>}</div>}
      </section>
    </section>
  </main>;
}

function findAnswer(id: string): ChainAnswer | undefined { return Object.values(chainAnswers).flat().find((answer) => answer.id === id); }
function tierLabel(tier: RarityTier): string { return tier === 'deep-cut' ? 'Deep Cut' : tier[0].toUpperCase() + tier.slice(1); }
function categoryArticle(category: string): 'a' | 'an' { return /^[aeiou]/i.test(category) ? 'an' : 'a'; }
