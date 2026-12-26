import { useEffect, useState } from 'react';
import { dailyGameStreak, loadDailyGameProgress, saveDailyGameProgress } from '../../lib/daily-game-progress';
import { dominoNode, dominoPuzzleForDate, evaluateDominoRoute, resolveDominoNode } from './rules';
import type { UiSound } from '../../lib/ui-sounds';

type DominoDay = { attempts: number; score: number; finished: boolean; routeIds: string[]; wildcardUsed: boolean };
const STORAGE_KEY = 'daily-puzzle-hub.domino.v1';
const emptyDay = (): DominoDay => ({ attempts: 0, score: 0, finished: false, routeIds: [], wildcardUsed: false });
const selectedSlots = (routeIds: string[]) => Array.from({ length: 4 }, (_, index) => routeIds[index] ?? '');

export default function DominoGame({ date, onSound }: { date: string; onSound: (sound: UiSound) => void }) {
  const puzzle = dominoPuzzleForDate(date);
  const [days, setDays] = useState(() => loadDailyGameProgress<DominoDay>(STORAGE_KEY));
  const progress = days[date] ?? emptyDay();
  const [draftValues, setDraftValues] = useState<Record<string, string[]>>({});
  const [fieldIssues, setFieldIssues] = useState<string[]>(['', '', '', '']);
  const drafts = draftValues[date] ?? selectedSlots(progress.routeIds).map((id) => dominoNode(id)?.name ?? '');
  const start = dominoNode(puzzle.startId)!;
  const end = dominoNode(puzzle.endId)!;
  const completeRoute = progress.routeIds.length === 4 && progress.routeIds.every(Boolean);
  const evaluation = completeRoute ? evaluateDominoRoute(progress.routeIds, puzzle, progress.wildcardUsed) : undefined;
  const streak = dailyGameStreak(days, date, (entry) => entry.finished);

  useEffect(() => { saveDailyGameProgress(STORAGE_KEY, days); }, [days]);

  function setDrafts(change: (current: string[]) => string[]) {
    setDraftValues((current) => ({ ...current, [date]: change(current[date] ?? selectedSlots(progress.routeIds).map((id) => dominoNode(id)?.name ?? '')) }));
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

  function commitSlot(index: number, value: string) {
    if (!value.trim()) return;
    const resolution = resolveDominoNode(value, puzzle, categories[index], selectedSlots(progress.routeIds).filter((_, i) => i !== index));
    if (resolution.kind === 'matched') {
      setDrafts((current) => current.map((draft, i) => i === index ? resolution.node.name : draft));
      setRouteSlot(index, resolution.node.id);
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

  function submitRoute() {
    if (progress.finished) return;
    const resolutions = drafts.map((value, index) => resolveDominoNode(value, puzzle, categories[index]));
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
    setDrafts((current) => ({ ...current, [date]: resolutions.map((resolution) => resolution.kind === 'matched' ? resolution.node.name : '') }));
    update({ routeIds });
    const attempts = progress.attempts + 1;
    const score = routeEvaluation.kind === 'scored' ? routeEvaluation.score : 0;
    update({ attempts, score, finished: score > 0 || attempts >= 3 });
    onSound(score > 0 ? 'correct' : 'incorrect');
    if (score > 0 || attempts >= 3) window.setTimeout(() => onSound('complete'), 220);
  }

  const done = progress.finished;
  const result = done && completeRoute ? evaluateDominoRoute(progress.routeIds, puzzle, progress.wildcardUsed) : undefined;
  const scoreCard = `DOMINO · ${date}\n${progress.score}/5 points\n${progress.attempts} route ${progress.attempts === 1 ? 'try' : 'tries'}\n${streak} day streak`;

  async function share() {
    try { await navigator.clipboard.writeText(scoreCard); } catch { /* clipboard can be unavailable */ }
  }

  const solutions = puzzle.solutions.map((route) => [start.name, ...route.map((id) => dominoNode(id)!.name), end.name]);
  const categories = puzzle.solutions[0].map((id) => dominoNode(id)!.categoryLabel);

  return <main id="main" className="main-layout single-game-layout">
    <section className="game-column">
      <div className="game-heading"><div><p className="eyebrow">DAILY ROUTE PUZZLE</p><h1>Domino</h1></div><div className="daily-stats"><b>{progress.score}</b> / 5 points <span className="stat-dot">·</span><b>{streak}</b> day streak</div></div>
      <section className="question-card domino-card" aria-labelledby="domino-title">
        <div className="question-topline"><span className="category-label">CURATED CONNECTIONS</span><span className="progress-label">TRY {Math.min(progress.attempts + (done ? 0 : 1), 3)} / 3</span></div>
        <h2 id="domino-title">{puzzle.title}</h2>
        <p className="question-prompt">Build a path with exactly four distinct stops. Every neighboring pair needs a sourced link. Fill each category hint; one wildcard can cover one missing category for one point.</p>

        <div className="domino-route" aria-label="Current route">
          <RouteNode node={start} fixed="START" />
          {Array.from({ length: 4 }, (_, index) => {
            const node = dominoNode(progress.routeIds[index]);
            return <div className="route-slot" key={`slot-${index}`}>{node ? <RouteNode node={node} fixed={`STOP ${index + 1}`} /> : <div className="route-placeholder"><span>{index + 1}</span><small>{categories[index]}</small></div>}</div>;
          })}
          <RouteNode node={end} fixed="FINISH" />
        </div>

        <div className="domino-controls">
          <div className="domino-choice-heading"><h3>Enter four stops</h3><span>Type an answer; Enter, Tab, or leaving the field standardizes a recognized name.</span></div>
          <div className="domino-input-grid">
            {categories.map((category, index) => <DominoCombobox
              key={`${date}-${index}`}
              index={index}
              category={category}
              value={drafts[index]}
              disabled={done}
              validationMessage={fieldIssues[index]}
              onChange={(value) => editSlot(index, value)}
              onCommit={(value) => commitSlot(index, value)}
            />)}
          </div>
          <div className="domino-actions">
            <button className="quiet-button" onClick={undoLast} disabled={done || !progress.routeIds.some(Boolean)}>Undo last</button>
            <label className="wildcard-toggle"><input type="checkbox" checked={progress.wildcardUsed} disabled={done} onChange={(event) => update({ wildcardUsed: event.target.checked })} /> Spend wildcard if one category is missing</label>
            <button className="submit-button" onClick={submitRoute} disabled={done}>CHECK ROUTE <span aria-hidden="true">→</span></button>
          </div>
        </div>

        {!done && progress.attempts > 0 && evaluation && <><p className="feedback-banner partial" role="status">{evaluation.kind === 'scored' ? 'Route accepted.' : evaluation.kind === 'broken-link' ? `The link between stops ${evaluation.brokenAt} and ${evaluation.brokenAt + 1} needs work.` : evaluation.kind === 'missing-categories' ? `Missing category: ${evaluation.missingCategories.map((category) => category.replace('-', ' ')).join(', ')}. Use the wildcard or choose another route.` : 'Each stop must be different.'} {3 - progress.attempts} tries left.</p>{'links' in evaluation && evaluation.links.length > 0 && <div className="route-facts">{evaluation.links.map((link, index) => <p key={`${link.a}-${link.b}-${index}`}><b>{dominoNode(link.a)?.name} → {dominoNode(link.b)?.name}:</b> {link.relation} <a href={link.source} target="_blank" rel="noreferrer" onClick={() => onSound('link')}>Source ↗</a></p>)}</div>}</>}
        {done && <section className="reveal-panel domino-reveal" aria-label="Route result"><div className="reveal-head"><span className="pixel-sparkle" aria-hidden="true">✦</span><div><p>DAILY ROUTE · {progress.score}/5</p><h3>{progress.score ? 'The links line up.' : 'The route is counted.'}</h3></div></div>
          {result?.kind === 'scored' && <div className="route-facts">{result.links.map((link, index) => <p key={`${link.a}-${link.b}-${index}`}><b>{dominoNode(link.a)?.name} → {dominoNode(link.b)?.name}:</b> {link.relation} <a href={link.source} target="_blank" rel="noreferrer" onClick={() => onSound('link')}>Source ↗</a></p>)}</div>}
          {!progress.score && <div className="solution-list"><p>Verified routes include:</p>{solutions.map((solution) => <p key={solution.join('→')}>{solution.join(' → ')}</p>)}</div>}
          <p className="result-summary">{progress.score ? `${progress.score} points · ${progress.attempts} ${progress.attempts === 1 ? 'try' : 'tries'} · ${streak} day streak` : `0 points · ${progress.attempts} tries used · ${streak} day streak`}</p>
          <button className="share-button" onClick={share}>SHARE SPOILER-FREE SCORE</button>
        </section>}
      </section>
    </section>
  </main>;
}

function DominoCombobox({ index, category, value, disabled, validationMessage, onChange, onCommit }: {
  index: number; category: string; value: string; disabled: boolean; validationMessage?: string;
  onChange: (value: string) => void; onCommit: (value: string) => void;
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
      onBlur={(event) => onCommit(event.currentTarget.value)}
      onKeyDown={(event) => {
        if (event.key === 'Enter' && !event.nativeEvent.isComposing) { event.preventDefault(); onCommit(event.currentTarget.value); }
      }}
    />
    {validationMessage && <small id={helpId} className="answer-explanation" aria-live="polite">{validationMessage}</small>}
  </div>;
}

function RouteNode({ node, fixed }: { node: NonNullable<ReturnType<typeof dominoNode>>; fixed: string }) {
  return <div className="route-node"><small>{fixed}</small><b>{node.name}</b><span>{node.categoryLabel}</span></div>;
}
