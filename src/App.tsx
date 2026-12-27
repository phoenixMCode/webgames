import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import EntityCombobox from './games/collector/EntityCombobox';
import DominoGame from './games/domino/DominoGame';
import FootnoteGame from './games/footnote/FootnoteGame';
import { assessAnswers, days, displayUtcDate, ensureTopicDataLoaded, isTopicDataLoaded, questionAnswerIndex, resolveAnswerInput, scoreCollectorRound, topicById } from './games/collector/rules';
import { consecutiveSolvedDays, getRoundProgress, loadProgress, saveProgress, updateRoundProgress, utcDateToday } from './lib/progress';
import { useUiSounds } from './lib/ui-sounds';
import type { RoundProgress, Topic } from './types';
import { Countdown, useQuestionClock } from './lib/use-question-clock';
import { formatPoints, rarityMultiplier, strongestTier, tierClass, tierNames } from './lib/rarity';
import { useDailyFlow } from './lib/daily-flow';
import { useFixedChallengeViewport } from './lib/use-fixed-challenge-viewport';
import { attemptOutcome } from './lib/attempt-outcome';
import { cueTierReveal, StartCountdown, useAnimatedScore, useFeedbackWindow } from './lib/daily-feedback';
import './hub.css';

type GameId = 'collector' | 'domino' | 'footnote';
const helpKey = (game: GameId) => `daily-puzzle-hub.help.${game}.v1`;
const emptyFieldIssues = ['', '', ''];
function hasSeenHelp(game: GameId) {
  try { return localStorage.getItem(helpKey(game)) === 'seen'; } catch { return false; }
}

const helpContent: Record<GameId, { title: string; steps: string[]; example: string }> = {
  collector: {
    title: 'How to play Collector',
    steps: ['Start once to open all three timed rounds.', 'Enter three different answers and cover as many traits as possible.', 'Each distinct answer-trait hit scores; extra answers covering a trait add more hits.'],
    example: 'Rarity is estimated from distinct verified options: Common x1, Uncommon x1.25, Rare x1.5, Deep Cut x2. A full-match answer earns Special x3 on its hits plus a +20 jackpot. Completing all five traits adds +5. Scores have no fixed maximum.',
  },
  domino: {
    title: 'How to play Domino',
    steps: ['Start once to open all three timed chain rounds.', 'Enter a unique answer in the shown category that starts with the required letter.', 'Its last letter sets the next prompt. Rejected entries can be corrected before time runs out; only a timeout scores zero and uses the saved fallback anchor.'],
    example: 'A correct answer’s final letter sets the next round’s required starting letter.',
  },
  footnote: {
    title: 'How to play Footnote',
    steps: ['Start once to open all three timed questions.', 'For each set of clues, enter one verified fact connecting them.', 'If it is not accepted, revise it before the same countdown ends. A valid connection or timeout advances automatically.'],
    example: 'Your connection must be true for every clue. Common ×1 through Deep Cut ×2 reflect distinct verified facts; an editorially marked surprising alternate may earn Special ×3. Aliases never count as extra facts.',
  },
};

function App() {
  useViewportCanvas();
  const [activeGame, setActiveGame] = useState<GameId>('collector');
  const scoredRoundRef = useRef('');
  const [today, setToday] = useState(utcDateToday);
  const liveDay = days.find((candidate) => candidate.date === today);
  const day = useMemo(() => liveDay ?? { ...days[0], date: today }, [liveDay, today]);
  const [saved, setSaved] = useState(() => loadProgress());
  const [inputDrafts, setInputDrafts] = useState<Record<string, string[]>>({});
  const [fieldIssueDrafts, setFieldIssueDrafts] = useState<Record<string, string[]>>({});
  const [notices, setNotices] = useState<Record<string, string>>({});
  const [readyTopicId, setReadyTopicId] = useState('');
  const [copied, setCopied] = useState(false);
  const [helpOpen, setHelpOpen] = useState(() => !hasSeenHelp('collector'));
  const helpButtonRef = useRef<HTMLButtonElement>(null);
  const [gameMenuOpen, setGameMenuOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const settingsButtonRef = useRef<HTMLButtonElement>(null);
  const gameMenuRef = useRef<HTMLDivElement>(null);
  const gameMenuButtonRef = useRef<HTMLButtonElement>(null);
  const { enabled: soundEnabled, toggle: toggleSound, play } = useUiSounds();
  const initialDaily = day.rounds.map((round) => getRoundProgress(saved, day.date, round.id));
  const dailyFlow = useDailyFlow('daily-puzzle-hub.collector.flow.v1', day.date, initialDaily.map((item) => item.submitted), initialDaily.map((item) => item.deadlineAt));
  const flow = dailyFlow.flow;
  useFixedChallengeViewport(activeGame === 'collector' && (flow.phase === 'countdown' || flow.phase === 'running' || flow.phase === 'feedback'));
  const feedback = useFeedbackWindow(flow);
  const activeIndex = Math.min(flow.roundIndex, 2);
  const activeRound = day.rounds[activeIndex];
  const topic = topicById.get(activeRound.topicId)!;
  const topicReady = isTopicDataLoaded(activeRound.topicId) || readyTopicId === activeRound.topicId;
  useEffect(() => {
    let current = true;
    if (activeRound.topicId === 'foods') void ensureTopicDataLoaded(activeRound.topicId).then(() => { if (current) setReadyTopicId('foods'); });
    return () => { current = false; };
  }, [activeRound.topicId]);
  const progress = getRoundProgress(saved, day.date, activeRound.id);
  const roundKey = `${day.date}:${activeRound.id}`;
  const inputs = inputDrafts[roundKey] ?? progress.draftInputs ?? ['', '', ''];
  const fieldIssues = fieldIssueDrafts[roundKey] ?? emptyFieldIssues;
  const notice = notices[roundKey] ?? '';
  const setInputs = (value: string[]) => setInputDrafts((current) => ({ ...current, [roundKey]: value }));
  const setFieldIssues = (value: string[] | ((current: string[]) => string[])) => setFieldIssueDrafts((current) => ({ ...current, [roundKey]: typeof value === 'function' ? value(current[roundKey] ?? ['', '', '']) : value }));
  const setNotice = (value: string) => setNotices((current) => ({ ...current, [roundKey]: value }));
  const allProgress = day.rounds.map((round) => getRoundProgress(saved, day.date, round.id));
  const submittedCount = allProgress.filter((item) => item.submitted).length;
  const totalScore = allProgress.reduce((total, item) => total + item.score, 0);
  const visibleScoreTarget = flow.phase === 'feedback' && !feedback.visible ? totalScore - progress.score : totalScore;
  const displayScore = useAnimatedScore(visibleScoreTarget);
  const streak = consecutiveSolvedDays(saved, today);
  const traits = activeRound.requiredTraitIds.map((id) => topic.traits.find((trait) => trait.id === id)!);
  const roundBreakdown = progress.scoringVersion === 3 ? progress.roundBreakdown : undefined;
  const cabinetItems = useMemo(() => day.rounds.flatMap((round, index) => {
    const item = getRoundProgress(saved, day.date, round.id);
    const sourceTopic = topicById.get(round.topicId)!;
    const resultReady = index !== activeIndex || flow.phase !== 'feedback' || feedback.visible;
    return item.submitted && resultReady ? item.answerIds.map((id) => sourceTopic.answers.find((answer) => answer.id === id)!).filter(Boolean) : [];
  }), [activeIndex, day, feedback.visible, flow.phase, saved]);
  const complete = flow.phase === 'complete';
  const promptRevealed = flow.phase === 'running' || flow.phase === 'feedback' || flow.phase === 'complete';
  const alternativeFacts = useMemo(() => {
    if (!complete) return [];
    return day.rounds.flatMap((round) => {
      const item = getRoundProgress(saved, day.date, round.id);
      const sourceTopic = topicById.get(round.topicId)!;
      const selected = new Set(item.answerIds);
      const indexes = questionAnswerIndex(sourceTopic, round);
      return sourceTopic.answers.flatMap((answer) => round.requiredTraitIds.flatMap((traitId) => {
        const fact = answer.facts[traitId];
        return !selected.has(answer.id) && fact?.text && /^https:\/\//i.test(fact.source) ? [{ answer, traitId, fact, options: indexes.get(traitId)?.length ?? 999 }] : [];
      })).sort((left, right) => left.options - right.options || left.answer.canonical.localeCompare(right.answer.canonical)).slice(0, 1);
    });
  }, [complete, day, saved]);
  const scoreText = `COLLECTOR · ${displayUtcDate(day.date)}\n${formatPoints(totalScore)} points\n${day.rounds.map((round, index) => { const item = getRoundProgress(saved, day.date, round.id); return `${index + 1}: ${item.submitted ? `${formatPoints(item.score)} pts (${formatPoints(item.baseScore ?? item.score)} base + ${formatPoints(item.bonusScore ?? 0)} bonus; ${tierNames(item.earnedTiers)})` : '—'}`; }).join('\n')}\n🔥 ${streak} day streak`;

  useEffect(() => { saveProgress(saved); }, [saved]);
  useEffect(() => {
    if (activeGame !== 'collector' || !fieldIssues.some(Boolean)) return;
    document.querySelector<HTMLInputElement>('.collector-play-shell input[aria-invalid="true"]')?.focus({ preventScroll: true });
  }, [activeGame, fieldIssues]);
  useEffect(() => {
    const now = new Date();
    const nextUtcMidnight = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
    const timer = window.setTimeout(() => {
      setToday(utcDateToday());
    }, Math.max(0, nextUtcMidnight - now.getTime() + 30));
    return () => window.clearTimeout(timer);
  }, [today]);

  function selectGame(game: GameId) {
    if (game !== activeGame) play('select');
    setActiveGame(game);
    setHelpOpen(!hasSeenHelp(game));
    setGameMenuOpen(false);
  }

  useEffect(() => {
    if (!gameMenuOpen) return;
    const menu = gameMenuRef.current;
    menu?.querySelector<HTMLButtonElement>('[role="menuitemradio"]')?.focus();
    function onPointerDown(event: PointerEvent) {
      if (event.target instanceof Node && !gameMenuRef.current?.contains(event.target)) setGameMenuOpen(false);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') { event.preventDefault(); setGameMenuOpen(false); gameMenuButtonRef.current?.focus(); return; }
      if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
      const items = [...(gameMenuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]') ?? [])];
      if (!items.length) return;
      event.preventDefault();
      const current = items.indexOf(document.activeElement as HTMLButtonElement);
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1 : (current + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
      items[next].focus();
    }
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => { document.removeEventListener('pointerdown', onPointerDown); document.removeEventListener('keydown', onKeyDown); };
  }, [gameMenuOpen]);

  function dismissHelp() {
    try { localStorage.setItem(helpKey(activeGame), 'seen'); } catch { /* help can still be dismissed for this visit */ }
    setHelpOpen(false);
    window.setTimeout(() => helpButtonRef.current?.focus(), 0);
  }

  function changeInput(index: number, value: string) {
    if (flow.phase !== 'running') return;
    const next = inputs.map((item, slot) => slot === index ? value : item);
    setInputs(next);
    setSaved((current) => updateRoundProgress(current, day.date, activeRound.id, { ...getRoundProgress(current, day.date, activeRound.id), draftInputs: next }));
    setFieldIssues((current) => current.map((item, slot) => slot === index ? '' : item));
    if (notice) setNotice('');
  }


  function startQuestion() {
    if (flow.phase !== 'ready') return;
    dailyFlow.start();
    play('select');
  }

  function submitGuess(expired = false) {
    const result = assessAnswers(inputs, topic, activeRound);
    const outcome = attemptOutcome({ running: flow.phase === 'running', locked: progress.submitted, valid: result.kind === 'result', expired });
    if (outcome === 'ignore') return;
    const roundKey = `${day.date}:${activeRound.id}`;
    if (scoredRoundRef.current === roundKey) return;
    if (outcome === 'timeout') {
      scoredRoundRef.current = roundKey;
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
      const missed: RoundProgress = { ...progress, submitted: true, score: 0, scoringVersion: 3, baseScore: 0, bonusScore: 0, earnedTiers: [], answerIds: [], matchedTraitIds: [], missingTraitIds: activeRound.requiredTraitIds, draftInputs: inputs };
      setSaved((current) => updateRoundProgress(current, day.date, activeRound.id, missed));
      dailyFlow.lock();
      setNotice('Time is up. No valid three-answer set was ready, so this round scores 0 points.');
      play('select');
      window.setTimeout(() => play('incorrect'), 350);
      if (submittedCount === 2) window.setTimeout(() => play('complete'), 2050);
      return;
    }
    if (outcome === 'retry' && result.kind === 'incomplete') {
      setFieldIssues(inputs.map((input) => input.trim() ? '' : 'Enter an answer for this field.'));
      setNotice('Fill all three answer fields before scoring this round.');
      return;
    }
    if (outcome === 'retry' && result.kind === 'invalid') {
      setFieldIssues(inputs.map((input) => {
        if (!input.trim()) return 'Enter an answer for this field.';
        const resolution = resolveAnswerInput(input, topic);
        return resolution.kind === 'ambiguous' ? `Could be more than one ${topic.answerType}; add detail.` : resolution.kind === 'unknown' ? `Not recognized as a ${topic.answerType}. Your text was kept.` : '';
      }));
      setNotice('Check the highlighted answer fields, then submit again.');
      return;
    }
    if (outcome === 'retry' && result.kind === 'duplicate') {
      const ids = inputs.map((input) => {
        const resolution = resolveAnswerInput(input, topic);
        return resolution.kind === 'matched' ? resolution.answer.id : '';
      });
      setFieldIssues(ids.map((id) => ids.filter((candidate) => candidate === id).length > 1 ? 'This answer is already used in another field.' : ''));
      setNotice('Each of your three answers must be different.');
      return;
    }
    if (result.kind !== 'result') return;
    scoredRoundRef.current = roundKey;
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    setInputs(result.answers.map((answer) => answer.canonical));
    setFieldIssues(['', '', '']);
    const award = scoreCollectorRound(result, topic, activeRound);
    const next: RoundProgress = {
      ...progress,
      submitted: true,
      score: award.total,
      scoringVersion: 3,
      baseScore: award.base,
      bonusScore: award.bonus,
      earnedTiers: award.tiers,
      roundBreakdown: award,
      answerIds: result.answers.map((answer) => answer.id),
      matchedTraitIds: result.matched,
      missingTraitIds: result.missing,
      draftInputs: result.answers.map((answer) => answer.canonical),
    };
    setSaved((current) => updateRoundProgress(current, day.date, activeRound.id, next));
    dailyFlow.lock();
    setNotice(`${expired ? 'Time is up. ' : ''}Round locked. Trait hits, rarity, and any round bonuses are being counted.`);
    play('select');
    if (award.tiers.length) cueTierReveal(play, strongestTier(award.tiers));
    else window.setTimeout(() => play('incorrect'), 350);
    if (submittedCount === 2) window.setTimeout(() => play('complete'), 2050);
  }

  const secondsLeft = useQuestionClock(flow.deadlineAt, flow.phase !== 'running', () => submitGuess(true));

  async function shareScore() {
    try {
      await navigator.clipboard.writeText(scoreText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch { setNotice('Copy is unavailable in this browser.'); }
  }

  return <div className="app-shell" data-theme={activeGame}>
    <header className="topbar">
      <a className="brand-lockup" href="#main" aria-label="Daily Puzzle Hub home" onClick={() => selectGame('collector')}>
        <img className={`brand-mark brand-mark-${activeGame}`} src={activeGame === 'collector' ? '/assets/collector/symbols/gem.png' : activeGame === 'domino' ? '/assets/collector/symbols/link.png' : '/assets/collector/symbols/quill.png'} alt="" />
        <span className="brand-game-name">{activeGame === 'collector' ? 'COLLECTOR' : activeGame === 'domino' ? 'DOMINO' : 'FOOTNOTE'}</span>
        <span className="brand-divider" />
        <span className="brand-caption">DAILY PUZZLE HUB</span>
      </a>
      <div className="header-right"><span className="header-date">{displayUtcDate(day.date, { month: 'short', day: 'numeric' })} · UTC</span>
        <div className="game-switcher" ref={gameMenuRef}>
          <button ref={gameMenuButtonRef} className="game-switcher-trigger" onClick={() => setGameMenuOpen((open) => !open)} aria-label="Choose game" aria-haspopup="menu" aria-expanded={gameMenuOpen} aria-controls="game-switcher-menu"><span aria-hidden="true">{activeGame === 'collector' ? '✦' : activeGame === 'domino' ? '▥' : '✎'}</span><span className="switcher-trigger-label">GAMES</span><span aria-hidden="true">⌄</span></button>
          {gameMenuOpen && <div className="game-switcher-menu" id="game-switcher-menu" role="menu" aria-label="Choose a daily game">
            {([['collector', '✦', 'Collector'], ['domino', '▥', 'Domino'], ['footnote', '✎', 'Footnote']] as const).map(([id, icon, label]) => <button key={id} role="menuitemradio" aria-checked={activeGame === id} className={activeGame === id ? 'game-switcher-item selected' : 'game-switcher-item'} onClick={() => selectGame(id)}><span className="switcher-game-icon" aria-hidden="true">{icon}</span><span>{label}</span><small>{activeGame === id ? 'Current' : 'Open'}</small></button>)}
          </div>}
        </div>
        <button className="sound-toggle" onClick={toggleSound} aria-label={soundEnabled ? 'Turn sound off' : 'Turn sound on'} aria-pressed={soundEnabled}>{soundEnabled ? 'SFX ON' : 'SFX OFF'}</button>
        <button ref={settingsButtonRef} className="icon-button settings-button" onClick={() => setSettingsOpen(true)} aria-label="Settings" aria-haspopup="dialog">⚙</button>
        <button ref={helpButtonRef} className="icon-button help-button" onClick={() => setHelpOpen(true)} aria-expanded={helpOpen} aria-controls="help-dialog" aria-label="How to play">?</button>
      </div>
    </header>
    {helpOpen && <HowToPlayDialog game={activeGame} onClose={dismissHelp} />}
    {settingsOpen && <SettingsDialog soundEnabled={soundEnabled} onToggleSound={toggleSound} onClose={() => { setSettingsOpen(false); settingsButtonRef.current?.focus(); }} />}

    {activeGame === 'collector' && <main id="main" data-phase={flow.phase} className={`main-layout collector-play-shell ${flow.phase === 'countdown' || flow.phase === 'running' || flow.phase === 'feedback' ? 'active-flow' : ''}`}>
      <div className="collector-sky" aria-hidden="true" style={{ '--altitude': `${Math.min(82, displayScore * 2)}px` } as React.CSSProperties}><span className="sky-cloud cloud-one"/><span className="sky-cloud cloud-two"/><span className="sky-cloud cloud-three"/><span className="sky-pilot"><img className="pilot-sprite" src="/assets/collector/symbols/person.png" alt=""/><b aria-hidden="true">✦</b></span><span className="sky-altitude">ALT {Math.round(displayScore * 2)} m</span></div>
      <section className="game-column" aria-label="Daily Collector game">
        <div className="game-heading">
          <div><p className="eyebrow">TODAY’S COLLECTION</p><h1>Three clues. Three finds.</h1></div>
          <div className="daily-stats"><span><b>{formatPoints(displayScore)}</b> points</span><span className="stat-dot">·</span><span><b>{streak}</b> day streak</span></div>
        </div>

        <div className="scene-window collector-scene-window" aria-hidden="true" style={{ '--altitude': `${Math.min(68, displayScore * 2)}px` } as React.CSSProperties}><span className="sky-cloud cloud-one"/><span className="sky-cloud cloud-two"/><span className="sky-pilot"><img className="pilot-sprite" src="/assets/collector/symbols/person.png" alt=""/><b aria-hidden="true">✦</b></span><span className="sky-altitude">SKYWARD</span></div>
        {promptRevealed && <div className="round-progress" aria-label={`Round ${activeIndex + 1} of 3`}>ROUND {activeIndex + 1} / 3</div>}

        <section className={`question-card ${flow.phase === 'countdown' ? 'countdown-state' : flow.phase === 'feedback' ? 'feedback-state' : ''}`} aria-label={promptRevealed ? `Collector round ${activeIndex + 1}` : 'Collector daily challenge'}>
        <div className="question-topline"><span className="category-label">{promptRevealed ? `${topic.category} · ${pluralAnswerType(topic.answerType)}` : 'DAILY CHALLENGE'}</span><span className="progress-label">{flow.phase === 'ready' ? 'READY' : flow.phase === 'countdown' ? 'GET READY' : flow.phase === 'complete' ? 'DAILY COMPLETE' : flow.phase === 'feedback' ? feedback.visible ? `ROUND ${activeIndex + 1} / 3 · ${formatPoints(progress.score)} POINTS` : `ROUND ${activeIndex + 1} / 3 · SCORE LOCKED` : <>ROUND {activeIndex + 1} / 3 · <Countdown seconds={secondsLeft ?? 60} /></>}</span></div>
          {flow.phase === 'countdown' && <StartCountdown seconds={feedback.secondsUntilPrompt} />}
          {flow.phase === 'feedback' && !feedback.visible && <div className="scoring-anticipation" role="status">Round locked · reveal in a moment</div>}
          {flow.phase === 'feedback' && feedback.visible && <section className={`compact-result ${tierClass(progress.earnedTiers)}`} aria-label={`Round ${activeIndex + 1} score result`}>
            <div className="result-scene collector-scene" aria-hidden="true"><span>✦</span><span>◆</span><span>✧</span></div><h3>ROUND {activeIndex + 1} RESULT · {formatPoints(progress.score)} points</h3><p className="tier-award">{tierNames(progress.earnedTiers)} · {formatPoints(progress.baseScore ?? progress.score)} base + {formatPoints(progress.bonusScore ?? 0)} bonus</p>
            {roundBreakdown ? <p className="round-hit-summary">{roundBreakdown.hitBase} credited trait hits · {roundBreakdown.completionBonus} completion points · {roundBreakdown.jackpotBonus} jackpot points</p> : <p className="round-hit-summary">Legacy score preserved under its original scoring.</p>}
            <p className="result-summary"><strong>Matched:</strong> {progress.matchedTraitIds.length ? traits.filter((trait) => progress.matchedTraitIds.includes(trait.id)).map((trait) => trait.label).join(', ') : 'none'}<br/><strong>Missed:</strong> {progress.missingTraitIds.length ? traits.filter((trait) => progress.missingTraitIds.includes(trait.id)).map((trait) => trait.label).join(', ') : 'none'}</p>
            <details className="result-facts"><summary>Verified facts</summary>{traits.filter((trait) => progress.matchedTraitIds.includes(trait.id)).map((trait) => {const answer=topic.answers.find((candidate)=>progress.answerIds.includes(candidate.id)&&candidate.facts[trait.id]);return answer?<p className="matched-fact" key={trait.id}><b>{trait.label}:</b> {answer.facts[trait.id].text}</p>:null;})}</details>
            {activeIndex < 2 && <p className="all-done" role="status">Next round in {feedback.secondsUntilAdvance} {feedback.secondsUntilAdvance === 1 ? 'second' : 'seconds'}.</p>}
          </section>}

          {promptRevealed && <><h2 id="question-title">{activeRound.title}</h2><p className="question-prompt">{activeRound.prompt}</p>
          <div className="trait-box"><div className="trait-heading"><span>FIVE SCORING TRAITS</span>{progress.submitted && feedback.visible && <strong className="round-score">{formatPoints(progress.score)} POINTS</strong>}</div>
            <ul className="trait-list">{traits.map((trait, index) => {
              const matched = progress.submitted && feedback.visible && progress.matchedTraitIds.includes(trait.id);
              const missed = progress.submitted && feedback.visible && progress.missingTraitIds.includes(trait.id);
              return <li key={trait.id} className={`${matched ? 'trait-matched' : ''} ${missed ? 'trait-missing' : ''}`}><span>{matched ? '✓' : missed ? '×' : String(index + 1).padStart(2, '0')}</span>{trait.label}{matched && roundBreakdown && <b className="trait-hit-stack">x{roundBreakdown.traitScores.find((item) => item.traitId === trait.id)?.hits.length ?? 1}</b>}</li>;
            })}</ul>
          </div></>}

          {flow.phase === 'ready' && <button className="start-challenge-button" onClick={startQuestion}>START COLLECTING <span aria-hidden="true">→</span></button>}
          {flow.phase === 'running' && <form className="guess-form" onSubmit={(event) => { event.preventDefault(); submitGuess(); }}>
            <fieldset disabled={flow.phase !== 'running' || !topicReady}>
              <legend>YOUR THREE ANSWERS</legend>
              {inputs.map((value, index) => <EntityCombobox key={`${activeRound.id}-${index}`} index={index} value={value} topic={topic} disabled={progress.submitted} validationMessage={fieldIssues[index]} onChange={(next) => changeInput(index, next)} onSelect={() => play('select')} />)}
            </fieldset>
            {!topicReady && <p role="status" className="answer-explanation">Loading the verified local food bank…</p>}
            <button className="submit-button" type="submit" disabled={!topicReady}>SUBMIT AND SCORE <span aria-hidden="true">→</span></button>
          </form>}

          {flow.phase === 'feedback' && !feedback.visible && <div className="scoring-anticipation" role="status">Round locked · revealing the verified score…</div>}
          {notice && (!progress.submitted || feedback.visible) && <p className={`feedback-banner ${progress.submitted ? progress.matchedTraitIds.length === 5 ? 'success' : 'partial' : ''}`} role="status" aria-live="polite">{notice}</p>}
          {progress.submitted && feedback.visible && <section className={`reveal-panel score-reveal ${tierClass(progress.earnedTiers)}`} aria-labelledby="reveal-heading"><div className="result-scene collector-scene" aria-hidden="true"><span>✦</span><span>◆</span><span>✧</span></div><div className="reveal-head"><span className="pixel-sparkle" aria-hidden="true">✦</span><div><p>ROUND {activeIndex + 1} RESULT · {formatPoints(progress.score)} PTS</p><h3 id="reveal-heading">{progress.matchedTraitIds.length === 5 ? 'Every trait collected.' : 'Your collection is counted.'}</h3></div></div>
            <CollectorRoundScoreDetails progress={progress} topic={topic} />
            <p className="tier-award">{progress.scoringVersion === 3 ? 'Rarity is estimated from distinct verified choices available for this question.' : 'Legacy tier and score preserved.'}</p>
            <p className="result-summary"><strong>Matched:</strong> {progress.matchedTraitIds.length ? traits.filter((trait) => progress.matchedTraitIds.includes(trait.id)).map((trait) => trait.label).join(', ') : 'none this round'}<br /><strong>Missed:</strong> {progress.missingTraitIds.length ? traits.filter((trait) => progress.missingTraitIds.includes(trait.id)).map((trait) => trait.label).join(', ') : 'none'}</p>
            <div className="fact-list">{traits.filter((trait) => progress.matchedTraitIds.includes(trait.id)).map((trait) => {
              const answer = topic.answers.find((candidate) => progress.answerIds.includes(candidate.id) && candidate.facts[trait.id]);
              if (!answer) return null;
              return <p className="matched-fact" key={trait.id}><b>{trait.label}:</b> {answer.facts[trait.id].text} <a href={answer.facts[trait.id].source} target="_blank" rel="noreferrer" onClick={() => play('link')}>Source ↗</a></p>;
            })}</div>
            {flow.phase === 'feedback' && activeIndex < 2 && <p className="all-done" role="status">Next round in {feedback.secondsUntilAdvance} {feedback.secondsUntilAdvance === 1 ? 'second' : 'seconds'}.</p>}
            {complete && <><p className="all-done">Milestone reached: 3/3 rounds. Today’s score is {formatPoints(totalScore)} points.</p>{alternativeFacts.length > 0 && <section className="postgame-discoveries" aria-label="Other verified answers"><h4>A few other verified finds</h4>{alternativeFacts.map(({ answer, traitId, fact }) => <p key={`${answer.id}:${traitId}`}><b>{answer.canonical}</b> · {fact.text} <a href={fact.source} target="_blank" rel="noreferrer" onClick={() => play('link')}>Source ↗</a></p>)}</section>}</>}
          </section>}
        </section>
      </section>

      <aside className="cabinet-column" aria-label="Collected answers and daily score">
        <div className="cabinet-heading"><div><p className="eyebrow">YOUR FINDS</p><h2>Collection cabinet</h2></div><img src="/assets/collector/symbols/chest.png" alt="" /></div>
        <div className="cabinet" aria-live="polite"><div className="cabinet-crown" />{[0, 1, 2].map((shelf) => {
          const items = cabinetItems.slice(shelf * 3, shelf * 3 + 3);
          return <div className="cabinet-shelf" key={shelf}>{items.length ? items.map((answer, index) => <div className="cabinet-item" key={`${answer.id}-${shelf}`} style={{ animationDelay: `${index * 90}ms` }}><img src="/assets/collector/symbols/gem.png" alt="" /><span>{answer.canonical}</span></div>) : <div className="cabinet-empty"><span>✧</span><small>{shelf === 0 ? 'Your first finds go here' : 'A shelf waiting to be filled'}</small></div>}</div>;
        })}<div className="cabinet-base"><span>{submittedCount} / 3 ROUNDS SCORED</span></div></div>
        <section className={`score-panel ${complete ? 'score-complete' : ''}`} aria-label="Cumulative score">
          <div><span className="score-icon">✦</span><span><b>{formatPoints(displayScore)} points</b><small>{submittedCount} of 3 rounds scored</small></span></div>
          {complete && <div className="finish-stats"><span>{streak} day streak</span><button onClick={shareScore}>{copied ? 'COPIED!' : 'SHARE SPOILER-FREE SCORE'}</button></div>}
        </section>
        {complete && <pre className="score-preview" aria-label="Spoiler-free scorecard">{scoreText}</pre>}
      </aside>
    </main>}
    {activeGame === 'domino' && <DominoGame key={`domino-${today}`} date={today} onSound={play} />}
    {activeGame === 'footnote' && <FootnoteGame key={`footnote-${today}`} date={today} onSound={play} />}
    <footer className="site-footer"><span>DAILY PUZZLE HUB · {activeGame.toUpperCase()}</span><span>Progress saves on this device · New puzzles at 00:00 UTC</span></footer>
  </div>;
}

export default App;

function CollectorRoundScoreDetails({ progress, topic }: { progress: RoundProgress; topic: Topic }) {
  const breakdown = progress.roundBreakdown;
  const animatedTotal = useAnimatedScore(progress.score, 0);

  if (!breakdown || progress.scoringVersion !== 3) return <section className="legacy-score-note" aria-label="Preserved legacy score"><strong>{formatPoints(progress.score)} points</strong><p>This saved round keeps its original scoring.</p></section>;
  return <section className="round-score-breakdown" aria-label="Round scoring breakdown" data-scoring-version="3">
    <div className="round-total-panel" aria-live="polite"><span>ROUND TOTAL</span><strong>{formatPoints(animatedTotal)} points</strong><small>{formatPoints(breakdown.base)} base + {formatPoints(breakdown.bonus)} bonus</small></div>
    <div className="trait-score-list" aria-label="Trait hits">
      {breakdown.traitScores.map((traitScore, traitIndex) => {
        const trait = topic.traits.find((candidate) => candidate.id === traitScore.traitId);
        return <div key={traitScore.traitId} className={`trait-score-row ${traitScore.hits.length > 1 ? 'trait-combo' : ''} ${traitScore.hits.some((hit) => hit.tier === 'special') ? 'trait-special-hit' : ''}`} style={{ animationDelay: `${traitIndex * 105}ms` }}>
          <div className="trait-score-heading"><b>{trait?.label ?? traitScore.traitId}</b><span>{traitScore.hits.length ? `x${traitScore.hits.length} hit${traitScore.hits.length === 1 ? '' : 's'}` : 'no hit'}</span><strong>{formatPoints(traitScore.total)} pts</strong></div>
          {traitScore.hits.length > 0 && <div className="trait-hit-badges">{traitScore.hits.map((hit, hitIndex) => {
            const answer = topic.answers.find((candidate) => candidate.id === hit.answerId);
            return <span key={hit.answerId} className={`trait-hit-badge tier-${hit.tier}`} style={{ animationDelay: `${traitIndex * 105 + hitIndex * 75}ms` }}><b>{answer?.canonical ?? 'Verified answer'}</b> · {tierNames([hit.tier])} x{rarityMultiplier[hit.tier]} · {formatPoints(hit.total)} pt{hit.total === 1 ? '' : 's'}</span>;
          })}</div>}
        </div>;
      })}
    </div>
    <div className="round-bonuses">
      {breakdown.completionBonus > 0 && <p className="completion-bonus"><b>Five-trait completion</b><span>+{formatPoints(breakdown.completionBonus)} points</span></p>}
      {breakdown.jackpotAnswerIds.map((answerId) => <p className="jackpot-bonus" key={answerId}><b>Special jackpot · {topic.answers.find((answer) => answer.id === answerId)?.canonical ?? 'Full-match answer'}</b><span>+20 points</span></p>)}
    </div>
    <p className="score-equation">{formatPoints(breakdown.base)} base + {formatPoints(breakdown.bonus)} bonus = <strong>{formatPoints(progress.score)} round points</strong></p>
    <small className="rarity-note">Rarity is an editorial estimate from verified choices for this question. Each distinct answer-trait hit is counted once.</small>
  </section>;
}

function pluralAnswerType(value: string): string {
  if (value === 'country') return 'countries';
  return `${value}s`;
}

function useViewportCanvas() {
  useLayoutEffect(() => {
    const root = document.documentElement;
    const viewport = window.visualViewport;
    const sync = () => {
      root.style.setProperty('--app-vv-height', `${viewport?.height ?? window.innerHeight}px`);
      root.style.setProperty('--app-vv-top', `${viewport?.offsetTop ?? 0}px`);
    };
    sync();
    viewport?.addEventListener('resize', sync);
    viewport?.addEventListener('scroll', sync);
    window.addEventListener('resize', sync);
    return () => {
      viewport?.removeEventListener('resize', sync);
      viewport?.removeEventListener('scroll', sync);
      window.removeEventListener('resize', sync);
      root.style.removeProperty('--app-vv-height');
      root.style.removeProperty('--app-vv-top');
    };
  }, []);
}

function HowToPlayDialog({ game, onClose }: { game: GameId; onClose: () => void }) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const firstButtonRef = useRef<HTMLButtonElement>(null);
  const backButtonRef = useRef<HTMLButtonElement>(null);
  const [page, setPage] = useState(0);
  const content = helpContent[game];

  useEffect(() => {
    firstButtonRef.current?.focus();
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') { event.preventDefault(); onClose(); return; }
      if (event.key !== 'Tab') return;
      const buttons = dialogRef.current?.querySelectorAll<HTMLElement>('button:not([disabled])');
      if (!buttons?.length) return;
      const first = buttons[0];
      const last = buttons[buttons.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onClose]);
  useEffect(() => { if (page === 1) backButtonRef.current?.focus({ preventScroll: true }); }, [page]);

  return <div className="help-overlay" onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <div className="help-dialog" id="help-dialog" ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="help-title" aria-describedby="help-example">
      <div className="help-dialog-heading"><div><p className="eyebrow">QUICK START</p><h2 id="help-title">{content.title}</h2></div>
        <button ref={firstButtonRef} className="help-dialog-close" onClick={onClose} aria-label="Close how to play">×</button>
      </div>
      <p className="help-page-count">PAGE {page + 1} / 2</p>
      {page === 0 ? <ol>{content.steps.slice(0, 2).map((step) => <li key={step}>{step}</li>)}</ol> : <><ol start={3}><li>{content.steps[2]}</li></ol><p className="help-example" id="help-example"><strong>Scoring:</strong> {content.example}</p></>}
      <div className="help-dialog-actions">
        {page === 1 && <button ref={backButtonRef} className="help-back" onClick={() => setPage(0)}>BACK</button>}
        {page === 0 ? <><button className="help-back help-skip" onClick={onClose}>GOT IT</button><button className="submit-button help-dialog-done" onClick={() => setPage(1)}>NEXT <span aria-hidden="true">→</span></button></> : <button className="submit-button help-dialog-done" onClick={onClose}>GOT IT · LET’S PLAY</button>}
      </div>
    </div>
  </div>;
}

function SettingsDialog({ soundEnabled, onToggleSound, onClose }: { soundEnabled: boolean; onToggleSound: () => void; onClose: () => void }) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    closeRef.current?.focus();
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') { event.preventDefault(); onClose(); return; }
      if (event.key !== 'Tab') return;
      const buttons = dialogRef.current?.querySelectorAll<HTMLElement>('button:not([disabled])');
      if (!buttons?.length) return;
      const first = buttons[0]; const last = buttons[buttons.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onClose]);
  return <div className="settings-overlay" onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="settings-dialog" ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="settings-title">
      <div className="settings-heading"><div><p className="eyebrow">PREFERENCES</p><h2 id="settings-title">Settings</h2></div><button ref={closeRef} className="help-dialog-close" onClick={onClose} aria-label="Close settings">×</button></div>
      <button className="settings-sound" onClick={onToggleSound} aria-pressed={soundEnabled}><span>Sound effects</span><b>{soundEnabled ? 'ON' : 'OFF'}</b></button>
      <p>Motion follows your device accessibility setting.</p>
    </section>
  </div>;
}
