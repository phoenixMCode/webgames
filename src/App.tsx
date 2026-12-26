import { useEffect, useMemo, useRef, useState } from 'react';
import EntityCombobox from './games/collector/EntityCombobox';
import DominoGame from './games/domino/DominoGame';
import FootnoteGame from './games/footnote/FootnoteGame';
import { assessAnswers, days, displayUtcDate, ensureTopicDataLoaded, isTopicDataLoaded, resolveAnswerInput, scoreCollectorResult, topicById } from './games/collector/rules';
import { consecutiveSolvedDays, getRoundProgress, loadProgress, saveProgress, updateRoundProgress, utcDateToday } from './lib/progress';
import { useUiSounds } from './lib/ui-sounds';
import type { RoundProgress } from './types';
import { Countdown, questionDeadlineAfter, useQuestionClock } from './lib/use-question-clock';
import { formatPoints, tierClass, tierNames } from './lib/rarity';
import './hub.css';

type GameId = 'collector' | 'domino' | 'footnote';
const helpKey = (game: GameId) => `daily-puzzle-hub.help.${game}.v1`;
function hasSeenHelp(game: GameId) {
  try { return localStorage.getItem(helpKey(game)) === 'seen'; } catch { return false; }
}

const helpContent: Record<GameId, { title: string; steps: string[]; example: string }> = {
  collector: {
    title: 'How to play Collector',
    steps: ['Start the Skyward Sprint to begin the 60-second clock.', 'Enter three different answers that cover as many traits as you can.', 'Submit once: each trait you match is one point, up to five.'],
    example: 'A trait shared by two answers still scores once. Common ×1, Uncommon ×1.25, Rare ×1.5, Deep Cut ×2, and exceptional multi-trait Special ×3 use estimated question-relative tiers.',
  },
  domino: {
    title: 'How to play Domino',
    steps: ['Start Chainfall to begin the first 60-second stop.', 'Connect the fixed start to the finish with four different linked stops, one at a time.', 'Check the route for up to five points. A wildcard can cover one missing category for one point.'],
    example: 'For example, a landmark can link to its city, then its country. Estimated rarity reflects verified alternate routes; a valid unlisted route can earn Special ×3.',
  },
  footnote: {
    title: 'How to play Footnote',
    steps: ['Start Fact Flight to begin the 60-second clock.', 'Read the three clues and enter one verified fact that connects all three.', 'A correct answer earns three points, or two after a hint. Revealing the connection earns one point.'],
    example: 'Your connection must be true for every clue. Common ×1 through Deep Cut ×2 reflect distinct verified facts; an editorially marked surprising alternate may earn Special ×3. Aliases never count as extra facts.',
  },
};

function App() {
  const [activeGame, setActiveGame] = useState<GameId>('collector');
  const [today, setToday] = useState(utcDateToday);
  const liveDay = days.find((candidate) => candidate.date === today);
  const day = useMemo(() => liveDay ?? { ...days[0], date: today }, [liveDay, today]);
  const [saved, setSaved] = useState(() => loadProgress());
  const [activeIndex, setActiveIndex] = useState(() => {
    const initial = loadProgress();
    const firstOpen = day.rounds.findIndex((round) => !getRoundProgress(initial, day.date, round.id).submitted);
    return firstOpen < 0 ? 2 : firstOpen;
  });
  const [inputs, setInputs] = useState(() => {
    const initial = loadProgress();
    const firstOpen = day.rounds.findIndex((round) => !getRoundProgress(initial, day.date, round.id).submitted);
    const round = day.rounds[firstOpen < 0 ? 2 : firstOpen];
    const item = getRoundProgress(initial, day.date, round.id);
    return item.draftInputs ?? (item.submitted
      ? item.answerIds.map((id) => topicById.get(round.topicId)?.answers.find((answer) => answer.id === id)?.canonical ?? '')
      : ['', '', '']);
  });
  const [readyTopicId, setReadyTopicId] = useState('');
  const [fieldIssues, setFieldIssues] = useState(['', '', '']);
  const [notice, setNotice] = useState('');
  const [copied, setCopied] = useState(false);
  const [helpOpen, setHelpOpen] = useState(() => !hasSeenHelp('collector'));
  const helpButtonRef = useRef<HTMLButtonElement>(null);
  const { enabled: soundEnabled, toggle: toggleSound, play } = useUiSounds();
  const activeRound = day.rounds[activeIndex];
  const topic = topicById.get(activeRound.topicId)!;
  const topicReady = isTopicDataLoaded(activeRound.topicId) || readyTopicId === activeRound.topicId;
  useEffect(() => {
    let current = true;
    if (activeRound.topicId === 'foods') void ensureTopicDataLoaded(activeRound.topicId).then(() => { if (current) setReadyTopicId('foods'); });
    return () => { current = false; };
  }, [activeRound.topicId]);
  const progress = getRoundProgress(saved, day.date, activeRound.id);
  const allProgress = day.rounds.map((round) => getRoundProgress(saved, day.date, round.id));
  const submittedCount = allProgress.filter((item) => item.submitted).length;
  const totalScore = allProgress.reduce((total, item) => total + item.score, 0);
  const streak = consecutiveSolvedDays(saved, today);
  const traits = activeRound.requiredTraitIds.map((id) => topic.traits.find((trait) => trait.id === id)!);
  const cabinetItems = useMemo(() => day.rounds.flatMap((round) => {
    const item = getRoundProgress(saved, day.date, round.id);
    const sourceTopic = topicById.get(round.topicId)!;
    return item.submitted ? item.answerIds.map((id) => sourceTopic.answers.find((answer) => answer.id === id)!).filter(Boolean) : [];
  }), [day, saved]);
  const complete = submittedCount === 3;
  const firstOpenIndex = day.rounds.findIndex((round) => !getRoundProgress(saved, day.date, round.id).submitted);
  const dailyScoreMax = 45;
  const scoreText = `COLLECTOR · ${displayUtcDate(day.date)}\n${formatPoints(totalScore)}/${dailyScoreMax} points\n${day.rounds.map((round, index) => { const item = getRoundProgress(saved, day.date, round.id); return `${index + 1}: ${item.submitted ? `${formatPoints(item.score)} pts (${formatPoints(item.baseScore ?? item.score)} base + ${formatPoints(item.bonusScore ?? 0)} bonus; ${tierNames(item.earnedTiers)})` : '—'}`; }).join('\n')}\n🔥 ${streak} day streak`;

  useEffect(() => { saveProgress(saved); }, [saved]);
  useEffect(() => {
    const now = new Date();
    const nextUtcMidnight = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
    const timer = window.setTimeout(() => {
      setToday(utcDateToday());
      setActiveIndex(0);
      setInputs(['', '', '']);
      setFieldIssues(['', '', '']);
      setNotice('');
    }, Math.max(0, nextUtcMidnight - now.getTime() + 30));
    return () => window.clearTimeout(timer);
  }, [today]);

  function selectGame(game: GameId) {
    if (game !== activeGame) play('select');
    setActiveGame(game);
    setHelpOpen(!hasSeenHelp(game));
  }

  function dismissHelp() {
    try { localStorage.setItem(helpKey(activeGame), 'seen'); } catch { /* help can still be dismissed for this visit */ }
    setHelpOpen(false);
    window.setTimeout(() => helpButtonRef.current?.focus(), 0);
  }

  function selectRound(index: number) {
    if (firstOpenIndex >= 0 && index > firstOpenIndex) return;
    if (index !== activeIndex) play('select');
    const round = day.rounds[index];
    const roundTopic = topicById.get(round.topicId)!;
    const item = getRoundProgress(saved, day.date, round.id);
    setActiveIndex(index);
    setInputs(item.draftInputs ?? (item.submitted ? item.answerIds.map((id) => roundTopic.answers.find((answer) => answer.id === id)?.canonical ?? '') : ['', '', '']));
    setFieldIssues(['', '', '']);
    setNotice('');
  }

  function changeInput(index: number, value: string) {
    const next = inputs.map((item, slot) => slot === index ? value : item);
    setInputs(next);
    setSaved((current) => updateRoundProgress(current, day.date, activeRound.id, { ...getRoundProgress(current, day.date, activeRound.id), draftInputs: next }));
    setFieldIssues((current) => current.map((item, slot) => slot === index ? '' : item));
    if (notice) setNotice('');
  }

  function startQuestion() {
    if (progress.submitted || progress.deadlineAt) return;
    setSaved((current) => updateRoundProgress(current, day.date, activeRound.id, { ...getRoundProgress(current, day.date, activeRound.id), deadlineAt: questionDeadlineAfter(), draftInputs: inputs }));
    play('select');
  }

  function submitGuess(expired = false) {
    if (progress.submitted) return;
    const result = assessAnswers(inputs, topic, activeRound);
    if (expired && result.kind !== 'result') {
      const missed: RoundProgress = { ...progress, submitted: true, score: 0, scoringVersion: 2, baseScore: 0, bonusScore: 0, earnedTiers: [], answerIds: [], matchedTraitIds: [], missingTraitIds: activeRound.requiredTraitIds, draftInputs: inputs };
      setSaved((current) => updateRoundProgress(current, day.date, activeRound.id, missed));
      setNotice('Time is up. No valid three-answer set was ready, so this round scores 0/5.');
      play('incorrect');
      if (submittedCount === 2) window.setTimeout(() => play('complete'), 220);
      return;
    }
    if (result.kind === 'incomplete') {
      setFieldIssues(inputs.map((input) => input.trim() ? '' : 'Enter an answer for this field.'));
      setNotice('Fill all three answer fields before scoring this round.');
      return;
    }
    if (result.kind === 'invalid') {
      setFieldIssues(inputs.map((input) => {
        if (!input.trim()) return 'Enter an answer for this field.';
        const resolution = resolveAnswerInput(input, topic);
        return resolution.kind === 'ambiguous' ? `Could be more than one ${topic.answerType}; add detail.` : resolution.kind === 'unknown' ? `Not recognized as a ${topic.answerType}. Your text was kept.` : '';
      }));
      setNotice('Check the highlighted answer fields, then submit again.');
      return;
    }
    if (result.kind === 'duplicate') {
      const ids = inputs.map((input) => {
        const resolution = resolveAnswerInput(input, topic);
        return resolution.kind === 'matched' ? resolution.answer.id : '';
      });
      setFieldIssues(ids.map((id) => ids.filter((candidate) => candidate === id).length > 1 ? 'This answer is already used in another field.' : ''));
      setNotice('Each of your three answers must be different.');
      return;
    }
    setInputs(result.answers.map((answer) => answer.canonical));
    setFieldIssues(['', '', '']);
    const award = scoreCollectorResult(result, topic, activeRound);
    const next: RoundProgress = {
      ...progress,
      submitted: true,
      score: award.total,
      scoringVersion: 2,
      baseScore: award.base,
      bonusScore: award.bonus,
      earnedTiers: award.tiers,
      answerIds: result.answers.map((answer) => answer.id),
      matchedTraitIds: result.matched,
      missingTraitIds: result.missing,
      draftInputs: result.answers.map((answer) => answer.canonical),
    };
    setSaved((current) => updateRoundProgress(current, day.date, activeRound.id, next));
    setNotice(`${expired ? 'Time is up. ' : ''}Round score: ${formatPoints(award.total)} points (${award.base} base + ${formatPoints(award.bonus)} bonus). ${result.matched.length} traits matched; ${result.missing.length} missed.`);
    play(award.base > 0 ? 'correct' : 'incorrect');
    if (submittedCount === 2) window.setTimeout(() => play('complete'), 220);
  }

  const secondsLeft = useQuestionClock(progress.deadlineAt, progress.submitted, () => submitGuess(true));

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
        <img className="brand-mark" src="/assets/collector/branding/wordmark.png" alt="Collector" />
        <span className="brand-divider" />
        <span className="brand-caption">DAILY PUZZLE HUB</span>
      </a>
      <div className="header-right"><span className="header-date">{displayUtcDate(day.date, { month: 'short', day: 'numeric' })} · UTC</span>
        <button className="sound-toggle" onClick={toggleSound} aria-label={soundEnabled ? 'Turn sound off' : 'Turn sound on'} aria-pressed={soundEnabled}>{soundEnabled ? 'SFX ON' : 'SFX OFF'}</button>
        <button ref={helpButtonRef} className="icon-button help-button" onClick={() => setHelpOpen(true)} aria-expanded={helpOpen} aria-controls="help-dialog" aria-label="How to play">?</button>
      </div>
    </header>
    <nav className="hub-nav" aria-label="Daily games">
      <button className={activeGame === 'collector' ? 'hub-tab active' : 'hub-tab'} aria-pressed={activeGame === 'collector'} onClick={() => selectGame('collector')}><span>01</span><b>Collector</b></button>
      <button className={activeGame === 'domino' ? 'hub-tab active' : 'hub-tab'} aria-pressed={activeGame === 'domino'} onClick={() => selectGame('domino')}><span>02</span><b>Domino</b></button>
      <button className={activeGame === 'footnote' ? 'hub-tab active' : 'hub-tab'} aria-pressed={activeGame === 'footnote'} onClick={() => selectGame('footnote')}><span>03</span><b>Footnote</b></button>
    </nav>
    {helpOpen && <HowToPlayDialog game={activeGame} onClose={dismissHelp} />}

    {activeGame === 'collector' && <main id="main" className="main-layout">
      <section className="game-column" aria-label="Daily Collector game">
        <div className="game-heading">
          <div><p className="eyebrow">TODAY’S COLLECTION</p><h1>Three clues. Three finds.</h1></div>
          <div className="daily-stats"><span><b>{formatPoints(totalScore)}</b> / {dailyScoreMax} points</span><span className="stat-dot">·</span><span><b>{streak}</b> day streak</span></div>
        </div>

        <nav className="round-nav" aria-label="Daily rounds">
          {day.rounds.map((round, index) => {
            const item = getRoundProgress(saved, day.date, round.id);
            return <button key={round.id} className={`round-tab ${activeIndex === index ? 'active' : ''} ${item.submitted ? 'done' : ''}`} onClick={() => selectRound(index)} disabled={firstOpenIndex >= 0 && index > firstOpenIndex} aria-current={activeIndex === index ? 'step' : undefined}>
              <span className="round-number">{item.submitted ? `${formatPoints(item.score)} pts` : `${index + 1}/3`}</span><span className="round-topic">{topicById.get(round.topicId)!.category}</span>
            </button>;
          })}
        </nav>

        <section className="question-card" aria-labelledby="question-title">
          <div className="question-topline"><span className="category-label">{topic.category} · {pluralAnswerType(topic.answerType)}</span><span className="progress-label">ROUND {activeIndex + 1} / 3 · {secondsLeft === undefined ? 'NOT STARTED' : progress.submitted ? `${formatPoints(progress.score)} POINTS` : <Countdown seconds={secondsLeft} />}</span></div>
          <h2 id="question-title">{activeRound.title}</h2><p className="question-prompt">{activeRound.prompt}</p>
          <div className="trait-box"><div className="trait-heading"><span>FIVE SCORING TRAITS</span>{progress.submitted && <strong className="round-score">{formatPoints(progress.score)}/15 POINTS</strong>}</div>
            <ul className="trait-list">{traits.map((trait, index) => {
              const matched = progress.submitted && progress.matchedTraitIds.includes(trait.id);
              const missed = progress.submitted && progress.missingTraitIds.includes(trait.id);
              return <li key={trait.id} className={`${matched ? 'trait-matched' : ''} ${missed ? 'trait-missing' : ''}`}><span>{matched ? '✓' : missed ? '×' : String(index + 1).padStart(2, '0')}</span>{trait.label}</li>;
            })}</ul>
          </div>

          {!progress.deadlineAt && !progress.submitted && <button className="start-challenge-button" onClick={startQuestion}>PLAY THE DAILY SKYWARD SPRINT <span aria-hidden="true">→</span></button>}
          <form className="guess-form" onSubmit={(event) => { event.preventDefault(); submitGuess(); }}>
            <fieldset disabled={progress.submitted || !topicReady || !progress.deadlineAt}>
              <legend>YOUR THREE ANSWERS</legend>
              {inputs.map((value, index) => <EntityCombobox key={`${activeRound.id}-${index}`} index={index} value={value} topic={topic} disabled={progress.submitted} validationMessage={fieldIssues[index]} onChange={(next) => changeInput(index, next)} onSelect={() => play('select')} />)}
            </fieldset>
            {!topicReady && <p role="status" className="answer-explanation">Loading the verified local food bank…</p>}
            <button className="submit-button" type="submit" disabled={progress.submitted || !topicReady || !progress.deadlineAt}> {progress.submitted ? 'SCORE LOCKED' : 'SUBMIT AND SCORE'} <span aria-hidden="true">→</span></button>
          </form>

          {notice && <p className={`feedback-banner ${progress.submitted ? progress.score === 5 ? 'success' : 'partial' : ''}`} role="status" aria-live="polite">{notice}</p>}
          {progress.submitted && <section className={`reveal-panel score-reveal ${tierClass(progress.earnedTiers)}`} aria-labelledby="reveal-heading"><div className="result-scene collector-scene" aria-hidden="true"><span>✦</span><span>◆</span><span>✧</span></div><div className="reveal-head"><span className="pixel-sparkle" aria-hidden="true">✦</span><div><p>ROUND {activeIndex + 1} RESULT · {formatPoints(progress.score)}/15 PTS</p><h3 id="reveal-heading">{progress.matchedTraitIds.length === 5 ? 'Every trait collected.' : 'Your collection is counted.'}</h3></div></div>
            <p className="tier-award"><b>{tierNames(progress.earnedTiers)}</b> · {progress.scoringVersion === 2 ? `${formatPoints(progress.baseScore ?? progress.score)} base + ${formatPoints(progress.bonusScore ?? 0)} bonus` : 'Legacy score preserved'}. Editorial rarity is estimated from verified choices available for this question.</p>
            <p className="result-summary"><strong>Matched:</strong> {progress.matchedTraitIds.length ? traits.filter((trait) => progress.matchedTraitIds.includes(trait.id)).map((trait) => trait.label).join(', ') : 'none this round'}<br /><strong>Missed:</strong> {progress.missingTraitIds.length ? traits.filter((trait) => progress.missingTraitIds.includes(trait.id)).map((trait) => trait.label).join(', ') : 'none'}</p>
            <div className="fact-list">{traits.filter((trait) => progress.matchedTraitIds.includes(trait.id)).map((trait) => {
              const answer = topic.answers.find((candidate) => progress.answerIds.includes(candidate.id) && candidate.facts[trait.id]);
              if (!answer) return null;
              return <p className="matched-fact" key={trait.id}><b>{trait.label}:</b> {answer.facts[trait.id].text} <a href={answer.facts[trait.id].source} target="_blank" rel="noreferrer" onClick={() => play('link')}>Source ↗</a></p>;
            })}</div>
            {activeIndex < 2 ? <button className="next-button" onClick={() => selectRound(activeIndex + 1)}>NEXT QUESTION <span>→</span></button> : complete ? <p className="all-done">That’s all three. Today’s score is {formatPoints(totalScore)}/45.</p> : <p className="all-done">Submit the other rounds to finish today’s score.</p>}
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
          <div><span className="score-icon">✦</span><span><b>{formatPoints(totalScore)} / {dailyScoreMax} points</b><small>{submittedCount} of 3 rounds scored</small></span></div>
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

function pluralAnswerType(value: string): string {
  if (value === 'country') return 'countries';
  return `${value}s`;
}

function HowToPlayDialog({ game, onClose }: { game: GameId; onClose: () => void }) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const firstButtonRef = useRef<HTMLButtonElement>(null);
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

  return <div className="help-overlay" onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <div className="help-dialog" id="help-dialog" ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="help-title" aria-describedby="help-example">
      <div className="help-dialog-heading"><div><p className="eyebrow">QUICK START</p><h2 id="help-title">{content.title}</h2></div>
        <button ref={firstButtonRef} className="help-dialog-close" onClick={onClose} aria-label="Close how to play">×</button>
      </div>
      <ol>{content.steps.map((step) => <li key={step}>{step}</li>)}</ol>
      <p className="help-example" id="help-example"><strong>Example:</strong> {content.example}</p>
      <button className="submit-button help-dialog-done" onClick={onClose}>GOT IT · LET’S PLAY</button>
    </div>
  </div>;
}
