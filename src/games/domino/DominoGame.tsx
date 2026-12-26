import { useEffect, useState } from 'react';
import { dailyGameStreak, loadDailyGameProgress, saveDailyGameProgress } from '../../lib/daily-game-progress';
import { dominoNode, dominoPuzzleForDate, evaluateDominoRoute, resolveDominoNode, rewardDominoRoute } from './rules';
import type { UiSound } from '../../lib/ui-sounds';
import { Countdown, questionDeadlineAfter, useQuestionClock } from '../../lib/use-question-clock';
import { formatPoints, tierClass, tierNames } from '../../lib/rarity';

type DominoDay = { attempts: number; score: number; finished: boolean; routeIds: string[]; wildcardUsed: boolean; deadlineAt?: number; drafts?: string[]; scoringVersion?: 2; baseScore?: number; bonusScore?: number; earnedTiers?: import('../../lib/rarity').RarityTier[] };
const STORAGE_KEY = 'daily-puzzle-hub.domino.v1';
const emptyDay = (): DominoDay => ({ attempts: 0, score: 0, finished: false, routeIds: [], wildcardUsed: false });
const selectedSlots = (routeIds: string[]) => Array.from({ length: 4 }, (_, index) => routeIds[index] ?? '');

export default function DominoGame({ date, onSound }: { date: string; onSound: (sound: UiSound) => void }) {
  const puzzle = dominoPuzzleForDate(date);
  const [days, setDays] = useState(() => loadDailyGameProgress<DominoDay>(STORAGE_KEY));
  const progress = days[date] ?? emptyDay();
  const [fieldIssues, setFieldIssues] = useState<string[]>(['', '', '', '']);
  const drafts = progress.drafts ?? selectedSlots(progress.routeIds).map((id) => dominoNode(id)?.name ?? '');
  const start = dominoNode(puzzle.startId)!;
  const end = dominoNode(puzzle.endId)!;
  const completeRoute = progress.routeIds.length === 4 && progress.routeIds.every(Boolean);
  const evaluation = completeRoute ? evaluateDominoRoute(progress.routeIds, puzzle, progress.wildcardUsed) : undefined;
  const activeStop = selectedSlots(progress.routeIds).findIndex((id) => !id);
  const streak = dailyGameStreak(days, date, (entry) => entry.finished);
  const categories = puzzle.solutions[0].map((id) => dominoNode(id)!.categoryLabel);

  useEffect(() => { saveDailyGameProgress(STORAGE_KEY, days); }, [days]);

  function setDrafts(change: (current: string[]) => string[]) {
    update({ drafts: change(progress.drafts ?? selectedSlots(progress.routeIds).map((id) => dominoNode(id)?.name ?? '')) });
  }

  function update(change: Partial<DominoDay>) {
    setDays((current) => ({ ...current, [date]: { ...(current[date] ?? emptyDay()), ...change } }));
  }

  function setRouteSlot(index: number, id: string) {
    const ids = selectedSlots(progress.routeIds);
    ids[index] = id;
    update({ routeIds: ids.some(Boolean) ? ids : [] });
  }

  function editSlot(index: number, value: string) {
    setDrafts((current) => current.map((draft, i) => i === index ? value : draft));
    setFieldIssues((current) => current.map((message, i) => i === index ? '' : message));
    if (progress.routeIds[index]) setRouteSlot(index, '');
  }

  function startRoute() {
    if (progress.finished || progress.deadlineAt) return;
    update({ deadlineAt: questionDeadlineAfter(), drafts: progress.drafts ?? selectedSlots(progress.routeIds).map((id) => dominoNode(id)?.name ?? '') });
    onSound('select');
  }

  function commitSlot(index: number, value: string, lock = false) {
    if (!value.trim()) return;
    if (index !== activeStop) return;
    const resolution = resolveDominoNode(value, puzzle, categories[index], selectedSlots(progress.routeIds).filter((_, i) => i !== index));
    if (resolution.kind === 'matched') {
      setDrafts((current) => current.map((draft, i) => i === index ? resolution.node.name : draft));
      if (lock) {
        const ids = selectedSlots(progress.routeIds);
        ids[index] = resolution.node.id;
        const nextStop = ids.findIndex((id) => !id);
        update({ routeIds: ids, deadlineAt: nextStop >= 0 ? questionDeadlineAfter() : progress.deadlineAt });
      }
      setFieldIssues((current) => current.map((message, i) => i === index ? '' : message));
      if (value !== resolution.node.name) onSound('select');
      return;
    }
    setFieldIssues((current) => current.map((message, i) => i === index ? resolution.kind === 'ambiguous' ? `More than one ${categories[index]} matches. Add detail.` : `Not recognized as a ${categories[index]}; your text was kept.` : message));
  }

  function undoLast() {
    if (progress.finished) return;
    const ids = selectedSlots(progress.routeIds);
    let index = -1;
    for (let slot = ids.length - 1; slot >= 0; slot -= 1) if (ids[slot]) { index = slot; break; }
    if (index < 0) return;
    ids[index] = '';
    setDrafts((current) => current.map((draft, i) => i === index ? '' : draft));
    update({ routeIds: ids.some(Boolean) ? ids : [] });
  }

  function submitRoute(expired = false) {
    if (progress.finished || !progress.deadlineAt) return;
    let routeDrafts = drafts;
    const candidateRouteIds = selectedSlots(progress.routeIds);
    if (expired && activeStop >= 0 && drafts[activeStop]?.trim()) {
      const resolution = resolveDominoNode(drafts[activeStop], puzzle, categories[activeStop], selectedSlots(progress.routeIds));
      if (resolution.kind === 'matched') {
        candidateRouteIds[activeStop] = resolution.node.id;
        routeDrafts = drafts.map((value, index) => index === activeStop ? resolution.node.name : value);
        update({ routeIds: candidateRouteIds, drafts: routeDrafts });
      }
    }
    if (expired && !candidateRouteIds.every(Boolean)) {
      const attempts = progress.attempts + 1;
      update({ attempts, score: 0, finished: true, drafts: routeDrafts, scoringVersion: 2, baseScore: 0, bonusScore: 0, earnedTiers: [] });
      onSound('incorrect');
      return;
    }
    const resolutions = routeDrafts.map((value, index) => resolveDominoNode(value, puzzle, categories[index]));
    if (resolutions.some((resolution) => resolution.kind !== 'matched')) {
      setFieldIssues(resolutions.map((resolution, index) => resolution.kind === 'unknown' ? `Not recognized as a ${categories[index]}; your text was kept.` : resolution.kind === 'ambiguous' ? `More than one ${categories[index]} matches. Add detail.` : ''));
      return;
    }
    const routeIds = resolutions.map((resolution) => resolution.kind === 'matched' ? resolution.node.id : '');
    const duplicateIds = routeIds.filter((id, index) => routeIds.indexOf(id) !== index);
    if (duplicateIds.length) {
      setFieldIssues(routeIds.map((id) => duplicateIds.includes(id) ? 'This stop is already used in another field.' : ''));
      return;
    }
    const routeEvaluation = evaluateDominoRoute(routeIds, puzzle, progress.wildcardUsed);
    setDrafts(() => resolutions.map((resolution) => resolution.kind === 'matched' ? resolution.node.name : ''));
    update({ routeIds });
    const attempts = progress.attempts + 1;
    const baseScore = routeEvaluation.kind === 'scored' ? routeEvaluation.score : 0;
    const award = rewardDominoRoute(routeIds, puzzle, baseScore);
    const score = award.total;
    update({ attempts, score, finished: expired || score > 0 || attempts >= 3, scoringVersion: 2, baseScore: award.base, bonusScore: award.bonus, earnedTiers: award.tiers });
    onSound(baseScore > 0 ? 'correct' : 'incorrect');
    if (baseScore > 0 || attempts >= 3) window.setTimeout(() => onSound('complete'), 220);
  }

  const secondsLeft = useQuestionClock(progress.deadlineAt, progress.finished, () => submitRoute(true));

  const done = progress.finished;
  const result = done && completeRoute ? evaluateDominoRoute(progress.routeIds, puzzle, progress.wildcardUsed) : undefined;
  const scoreCard = `DOMINO · ${date}\n${formatPoints(progress.score)}/15 points\n${progress.scoringVersion === 2 ? `${formatPoints(progress.baseScore ?? progress.score)} base + ${formatPoints(progress.bonusScore ?? 0)} bonus · ${tierNames(progress.earnedTiers)}` : 'Legacy score preserved'}\n${progress.attempts} route ${progress.attempts === 1 ? 'try' : 'tries'}\n${streak} day streak`;

  async function share() {
    try { await navigator.clipboard.writeText(scoreCard); } catch { /* clipboard can be unavailable */ }
  }

  const solutions = puzzle.solutions.map((route) => [start.name, ...route.map((id) => dominoNode(id)!.name), end.name]);
  return <main id="main" className="main-layout single-game-layout">
    <section className="game-column">
      <div className="game-heading"><div><p className="eyebrow">DAILY CHAINFALL</p><h1>Domino</h1></div><div className="daily-stats"><b>{formatPoints(progress.score)}</b> / 15 points <span className="stat-dot">·</span><b>{streak}</b> day streak</div></div>
      <section className="question-card domino-card" aria-labelledby="domino-title">
        <div className="question-topline"><span className="category-label">CURATED CONNECTIONS</span><span className="progress-label">{done ? `${formatPoints(progress.score)}/15 POINTS` : secondsLeft === undefined ? 'NOT STARTED' : <Countdown seconds={secondsLeft} />}</span></div>
        <h2 id="domino-title">{puzzle.title}</h2>
        <p className="question-prompt">Build a path with exactly four distinct stops. Every neighboring pair needs a sourced link. Fill each category hint; one wildcard can cover one missing category for one point.</p>

        <div className="domino-route" aria-label="Current route">
          <RouteNode node={start} fixed="START" />
          {Array.from({ length: 4 }, (_, index) => {
            const node = dominoNode(progress.routeIds[index]);
            return <div className="route-slot" key={`slot-${index}`}>{node ? <RouteNode node={node} fixed={`STOP ${index + 1}`} /> : <div className="route-placeholder"><span>{index + 1}</span><small>{index === activeStop && progress.deadlineAt && !done ? categories[index] : 'STOP'}</small></div>}</div>;
          })}
          <RouteNode node={end} fixed="FINISH" />
        </div>

        <div className="domino-controls">
          {!progress.deadlineAt && !done && <button className="start-challenge-button" onClick={startRoute}>PLAY THE DAILY CHAINFALL <span aria-hidden="true">→</span></button>}
          {progress.deadlineAt && !done && activeStop >= 0 && <>
            <div className="domino-choice-heading"><h3>Stop {activeStop + 1} of 4</h3><span>Connect the next stop in the route.</span></div>
            <div className="domino-input-grid">
              <DominoCombobox
                key={`${date}-${activeStop}`}
                index={activeStop}
                category={categories[activeStop]}
                value={drafts[activeStop]}
                disabled={done}
                validationMessage={fieldIssues[activeStop]}
                onChange={(value) => editSlot(activeStop, value)}
                onCommit={(value, lock) => commitSlot(activeStop, value, lock)}
              />
              <button className="quiet-button lock-stop-button" onClick={() => commitSlot(activeStop, drafts[activeStop], true)}>LOCK STOP {activeStop + 1}</button>
            </div>
          </>}
          {progress.deadlineAt && !done && activeStop < 0 && <p className="result-summary">Four stops are in place. Score this route before the timer ends.</p>}
          <div className="domino-actions">
            <button className="quiet-button" onClick={undoLast} disabled={done || !progress.deadlineAt || !progress.routeIds.some(Boolean)}>Undo last</button>
            <label className="wildcard-toggle"><input type="checkbox" checked={progress.wildcardUsed} disabled={done} onChange={(event) => update({ wildcardUsed: event.target.checked })} /> Spend wildcard if one category is missing</label>
            <button className="submit-button" onClick={() => submitRoute()} disabled={done || !progress.deadlineAt || activeStop >= 0}>CHECK ROUTE <span aria-hidden="true">→</span></button>
          </div>
        </div>

        {!done && progress.attempts > 0 && evaluation && <><p className="feedback-banner partial" role="status">{evaluation.kind === 'scored' ? 'Route accepted.' : evaluation.kind === 'broken-link' ? `The link between stops ${evaluation.brokenAt} and ${evaluation.brokenAt + 1} needs work.` : evaluation.kind === 'missing-categories' ? `Missing category: ${evaluation.missingCategories.map((category) => category.replace('-', ' ')).join(', ')}. Use the wildcard or choose another route.` : 'Each stop must be different.'} {3 - progress.attempts} tries left.</p>{'links' in evaluation && evaluation.links.length > 0 && <div className="route-facts">{evaluation.links.map((link, index) => <p key={`${link.a}-${link.b}-${index}`}><b>{dominoNode(link.a)?.name} → {dominoNode(link.b)?.name}:</b> {link.relation} <a href={link.source} target="_blank" rel="noreferrer" onClick={() => onSound('link')}>Source ↗</a></p>)}</div>}</>}
        {done && <section className={`reveal-panel domino-reveal ${tierClass(progress.earnedTiers)}`} aria-label="Route result"><div className="result-scene domino-scene" aria-hidden="true"><span>1</span><span>2</span><span>3</span><span>4</span><span>5</span></div><div className="reveal-head"><span className="pixel-sparkle" aria-hidden="true">✦</span><div><p>DAILY ROUTE · {formatPoints(progress.score)}/15 PTS</p><h3>{progress.score ? 'The links line up.' : 'The route is counted.'}</h3></div></div>
          {result?.kind === 'scored' && <div className="route-facts">{result.links.map((link, index) => <p key={`${link.a}-${link.b}-${index}`}><b>{dominoNode(link.a)?.name} → {dominoNode(link.b)?.name}:</b> {link.relation} <a href={link.source} target="_blank" rel="noreferrer" onClick={() => onSound('link')}>Source ↗</a></p>)}</div>}
          {!progress.score && <div className="solution-list"><p>Verified routes include:</p>{solutions.map((solution) => <p key={solution.join('→')}>{solution.join(' → ')}</p>)}</div>}
          <p className="tier-award"><b>{tierNames(progress.earnedTiers)}</b> · {progress.scoringVersion === 2 ? `${formatPoints(progress.baseScore ?? progress.score)} base + ${formatPoints(progress.bonusScore ?? 0)} bonus` : 'Legacy score preserved'}. Estimated tier reflects verified alternate routes in today’s graph.</p>
          <p className="result-summary">{progress.score ? `${formatPoints(progress.score)} points · ${progress.attempts} ${progress.attempts === 1 ? 'try' : 'tries'} · ${streak} day streak` : `0 points · ${progress.attempts} tries used · ${streak} day streak`}</p>
          <button className="share-button" onClick={share}>SHARE SPOILER-FREE SCORE</button>
        </section>}
      </section>
    </section>
  </main>;
}

function DominoCombobox({ index, category, value, disabled, validationMessage, onChange, onCommit }: {
  index: number; category: string; value: string; disabled: boolean; validationMessage?: string;
  onChange: (value: string) => void; onCommit: (value: string, lock: boolean) => void;
}) {
  const helpId = `domino-stop-${index + 1}-help`;

  return <div className="domino-answer-field">
    <label htmlFor={`domino-stop-${index + 1}`}>Stop {index + 1} <span>{category}</span></label>
    <input
      id={`domino-stop-${index + 1}`}
      className="domino-stop-input"
      aria-label={`Domino stop ${index + 1}, ${category}`}
      aria-invalid={Boolean(validationMessage)}
      aria-describedby={validationMessage ? helpId : undefined}
      autoComplete="off"
      autoCorrect="off"
      spellCheck={false}
      value={value}
      disabled={disabled}
      placeholder={`Type a ${category}`}
      onChange={(event) => onChange(event.target.value)}
      onBlur={(event) => onCommit(event.currentTarget.value, false)}
      onKeyDown={(event) => {
        if (event.key === 'Enter' && !event.nativeEvent.isComposing) { event.preventDefault(); onCommit(event.currentTarget.value, true); }
      }}
    />
    {validationMessage && <small id={helpId} className="answer-explanation" aria-live="polite">{validationMessage}</small>}
  </div>;
}

function RouteNode({ node, fixed }: { node: NonNullable<ReturnType<typeof dominoNode>>; fixed: string }) {
  return <div className="route-node"><small>{fixed}</small><b>{node.name}</b><span>{node.categoryLabel}</span></div>;
}
