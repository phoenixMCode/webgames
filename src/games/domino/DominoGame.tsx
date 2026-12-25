import { useEffect, useState } from 'react';
import { dailyGameStreak, loadDailyGameProgress, saveDailyGameProgress } from '../../lib/daily-game-progress';
import { dominoNode, dominoPuzzleForDate, evaluateDominoRoute } from './rules';

type DominoDay = { attempts: number; score: number; finished: boolean; routeIds: string[]; wildcardUsed: boolean };
const STORAGE_KEY = 'daily-puzzle-hub.domino.v1';
const emptyDay = (): DominoDay => ({ attempts: 0, score: 0, finished: false, routeIds: [], wildcardUsed: false });

export default function DominoGame({ date }: { date: string }) {
  const puzzle = dominoPuzzleForDate(date);
  const [days, setDays] = useState(() => loadDailyGameProgress<DominoDay>(STORAGE_KEY));
  const progress = days[date] ?? emptyDay();
  const start = dominoNode(puzzle.startId)!;
  const end = dominoNode(puzzle.endId)!;
  const available = puzzle.poolIds.filter((id) => !progress.routeIds.includes(id)).map((id) => dominoNode(id)!);
  const evaluation = progress.routeIds.length === 4 ? evaluateDominoRoute(progress.routeIds, puzzle, progress.wildcardUsed) : undefined;
  const streak = dailyGameStreak(days, date, (entry) => entry.finished);

  useEffect(() => { saveDailyGameProgress(STORAGE_KEY, days); }, [days]);

  function update(change: Partial<DominoDay>) {
    setDays((current) => ({ ...current, [date]: { ...(current[date] ?? emptyDay()), ...change } }));
  }

  function addNode(id: string) {
    if (progress.finished || progress.routeIds.length >= 4) return;
    update({ routeIds: [...progress.routeIds, id] });
  }

  function removeLast() {
    if (progress.finished) return;
    update({ routeIds: progress.routeIds.slice(0, -1) });
  }

  function submitRoute() {
    if (progress.finished || progress.routeIds.length !== 4 || !evaluation) return;
    const attempts = progress.attempts + 1;
    const score = evaluation.kind === 'scored' ? evaluation.score : 0;
    update({ attempts, score, finished: score > 0 || attempts >= 3 });
  }

  const done = progress.finished;
  const result = done ? evaluateDominoRoute(progress.routeIds, puzzle, progress.wildcardUsed) : undefined;
  const scoreCard = `DOMINO · ${date}\n${progress.score}/5 points\n${progress.attempts} route ${progress.attempts === 1 ? 'try' : 'tries'}\n${streak} day streak`;

  async function share() {
    try { await navigator.clipboard.writeText(scoreCard); } catch { /* clipboard can be unavailable */ }
  }

  const solutions = puzzle.solutions.map((route) => [start.name, ...route.map((id) => dominoNode(id)!.name), end.name]);

  return <main id="main" className="main-layout single-game-layout">
    <section className="game-column">
      <div className="game-heading"><div><p className="eyebrow">DAILY ROUTE PUZZLE</p><h1>Domino</h1></div><div className="daily-stats"><b>{progress.score}</b> / 5 points <span className="stat-dot">·</span><b>{streak}</b> day streak</div></div>
      <section className="question-card domino-card" aria-labelledby="domino-title">
        <div className="question-topline"><span className="category-label">CURATED CONNECTIONS</span><span className="progress-label">TRY {Math.min(progress.attempts + (done ? 0 : 1), 3)} / 3</span></div>
        <h2 id="domino-title">{puzzle.title}</h2>
        <p className="question-prompt">Build a path with exactly four distinct stops. Every neighboring pair needs a sourced link. Include {puzzle.requiredCategories.map((category) => category.replace('-', ' ')).join(', ')}; one wildcard can cover one missing category for one point.</p>

        <div className="domino-route" aria-label="Current route">
          <RouteNode node={start} fixed="START" />
          {Array.from({ length: 4 }, (_, index) => {
            const node = dominoNode(progress.routeIds[index]);
            return <div className="route-slot" key={`slot-${index}`}>{node ? <RouteNode node={node} fixed={`STOP ${index + 1}`} /> : <div className="route-placeholder"><span>{index + 1}</span><small>Choose a stop</small></div>}</div>;
          })}
          <RouteNode node={end} fixed="FINISH" />
        </div>

        <div className="domino-controls">
          <div className="domino-choice-heading"><h3>Available cards</h3><span>Choose four, in order</span></div>
          <div className="domino-card-grid">{available.map((node) => <button className="domino-node-card" key={node.id} onClick={() => addNode(node.id)} disabled={done || progress.routeIds.length >= 4}>
            <img src={`/assets/collector/symbols/${node.category === 'star' ? 'jupiter' : node.category === 'planet-group' ? 'map' : node.category === 'spacecraft' ? 'saturn' : node.category === 'system' ? 'globe' : 'earth'}.png`} alt="" />
            <span>{node.name}</span><small>{node.categoryLabel}</small>
          </button>)}</div>
          <div className="domino-actions">
            <button className="quiet-button" onClick={removeLast} disabled={done || progress.routeIds.length === 0}>Undo last</button>
            <label className="wildcard-toggle"><input type="checkbox" checked={progress.wildcardUsed} disabled={done} onChange={(event) => update({ wildcardUsed: event.target.checked })} /> Spend wildcard if one category is missing</label>
            <button className="submit-button" onClick={submitRoute} disabled={done || progress.routeIds.length !== 4}>CHECK ROUTE <span aria-hidden="true">→</span></button>
          </div>
        </div>

        {!done && progress.attempts > 0 && evaluation && <><p className="feedback-banner partial" role="status">{evaluation.kind === 'scored' ? 'Route accepted.' : evaluation.kind === 'broken-link' ? `The link between stops ${evaluation.brokenAt} and ${evaluation.brokenAt + 1} needs work.` : evaluation.kind === 'missing-categories' ? `Missing category: ${evaluation.missingCategories.map((category) => category.replace('-', ' ')).join(', ')}. Use the wildcard or choose another route.` : 'Each stop must be a different card.'} {3 - progress.attempts} tries left.</p>{'links' in evaluation && evaluation.links.length > 0 && <div className="route-facts">{evaluation.links.map((link, index) => <p key={`${link.a}-${link.b}-${index}`}><b>{dominoNode(link.a)?.name} → {dominoNode(link.b)?.name}:</b> {link.relation} <a href={link.source} target="_blank" rel="noreferrer">Source ↗</a></p>)}</div>}</>}
        {done && <section className="reveal-panel domino-reveal" aria-label="Route result"><div className="reveal-head"><span className="pixel-sparkle" aria-hidden="true">✦</span><div><p>DAILY ROUTE · {progress.score}/5</p><h3>{progress.score ? 'The links line up.' : 'The route is counted.'}</h3></div></div>
          {result?.kind === 'scored' && <div className="route-facts">{result.links.map((link, index) => <p key={`${link.a}-${link.b}-${index}`}><b>{dominoNode(link.a)?.name} → {dominoNode(link.b)?.name}:</b> {link.relation} <a href={link.source} target="_blank" rel="noreferrer">Source ↗</a></p>)}</div>}
          {!progress.score && <div className="solution-list"><p>Verified routes include:</p>{solutions.map((solution) => <p key={solution.join('→')}>{solution.join(' → ')}</p>)}</div>}
          <p className="result-summary">{progress.score ? `${progress.score} points · ${progress.attempts} ${progress.attempts === 1 ? 'try' : 'tries'} · ${streak} day streak` : `0 points · ${progress.attempts} tries used · ${streak} day streak`}</p>
          <button className="share-button" onClick={share}>SHARE SPOILER-FREE SCORE</button>
        </section>}
      </section>
    </section>
    <aside className="cabinet-column game-side-note"><div className="cabinet-heading"><div><p className="eyebrow">THE RULE</p><h2>Follow the links</h2></div><img src="/assets/collector/symbols/link.png" alt="" /></div>
      <p>Each connection is a small, sourced fact. Your four-stop chain is checked after you submit, so the cards do not hint at which neighbor is right.</p>
      <p>Five points for all {puzzle.requiredCategories.length} required categories. If one category is missing, spend the wildcard for four points. Three tries; no score can be added twice.</p>
      <p className="side-hint">Streaks are counted only after the day's route is finished.</p>
    </aside>
  </main>;
}

function RouteNode({ node, fixed }: { node: NonNullable<ReturnType<typeof dominoNode>>; fixed: string }) {
  return <div className="route-node"><small>{fixed}</small><b>{node.name}</b><span>{node.categoryLabel}</span></div>;
}
