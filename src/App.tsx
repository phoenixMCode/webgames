import { useEffect, useMemo, useState } from 'react';
import { assessAnswers, days, displayUtcDate, topicById, trioKey } from './games/collector/rules';
import { consecutiveSolvedDays, getRoundProgress, loadProgress, saveProgress, updateRoundProgress, utcDateToday } from './lib/progress';
import type { RoundProgress } from './types';

function App() {
  const [today, setToday] = useState(utcDateToday);
  const liveDay = days.find((candidate) => candidate.date === today);
  const day = liveDay ?? { ...days[0], date: today };
  const [saved, setSaved] = useState(() => loadProgress());
  const [activeIndex, setActiveIndex] = useState(() => {
    if (!liveDay) return 0;
    const initial = loadProgress();
    const open = day.rounds.findIndex((round) => !getRoundProgress(initial, day.date, round.id).solved);
    return open < 0 ? 2 : open;
  });
  const [inputs, setInputs] = useState(['', '', '']);
  const [notice, setNotice] = useState('');
  const [copied, setCopied] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const activeRound = day.rounds[activeIndex];
  const topic = topicById.get(activeRound.topicId)!;
  const progress = getRoundProgress(saved, day.date, activeRound.id);
  const allProgress = day.rounds.map((round) => getRoundProgress(saved, day.date, round.id));
  const solvedCount = allProgress.filter((item) => item.solved).length;
  const attemptsToday = allProgress.reduce((total, item) => total + item.attempts, 0);
  const streak = consecutiveSolvedDays(saved, today);
  const solved = progress.solved;
  const traits = activeRound.requiredTraitIds.map((id) => topic.traits.find((trait) => trait.id === id)!);
  const cabinetItems = useMemo(() => day.rounds.flatMap((round) => {
    const item = getRoundProgress(saved, day.date, round.id);
    const sourceTopic = topicById.get(round.topicId)!;
    return item.solved ? item.answerIds.map((id) => sourceTopic.answers.find((answer) => answer.id === id)!).filter(Boolean) : [];
  }), [day, saved]);
  const scoreText = `COLLECTOR · ${displayUtcDate(day.date)}\n${solvedCount}/3 rounds · ${attemptsToday} ${attemptsToday === 1 ? 'attempt' : 'attempts'}\n${day.rounds.map((round) => getRoundProgress(saved, day.date, round.id).solved ? '■■■■■' : '□□□□□').join('\n')}\n${streak ? `🔥 ${streak} day streak` : 'Daily cabinet'}`;

  useEffect(() => { saveProgress(saved); }, [saved]);
  useEffect(() => {
    const now = new Date();
    const nextUtcMidnight = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
    const timer = window.setTimeout(() => {
      setToday(utcDateToday());
      setActiveIndex(0);
      setInputs(['', '', '']);
      setNotice('');
    }, Math.max(0, nextUtcMidnight - now.getTime() + 30));
    return () => window.clearTimeout(timer);
  }, [today]);

  function selectRound(index: number) {
    setActiveIndex(index);
    setInputs(['', '', '']);
    setNotice('');
  }

  function submitGuess() {
    const result = assessAnswers(inputs, topic, activeRound);
    if (result.kind === 'incomplete') { setNotice('Enter three answers before submitting.'); return; }
    if (result.kind === 'invalid') { setNotice('One or more entries did not match this category. Check your spelling and try again.'); return; }
    if (result.kind === 'duplicate') { setNotice('Use three different answers. Each entry must be distinct.'); return; }
    const key = trioKey(result.answers.map((answer) => answer.id));
    if (progress.triedSets.includes(key)) { setNotice('You already submitted that set. Change at least one answer to make a new attempt.'); return; }
    const next: RoundProgress = {
      attempts: progress.attempts + 1,
      solved: result.kind === 'solved',
      triedSets: [...progress.triedSets, key],
      answerIds: result.kind === 'solved' ? result.answers.map((answer) => answer.id) : [],
      matchedTraitIds: result.matched,
      missingTraitIds: result.missing,
    };
    setSaved((current) => updateRoundProgress(current, day.date, activeRound.id, next));
    setNotice(result.kind === 'solved' ? 'All five traits matched. Three new finds are in your cabinet!' : `Matched ${result.matched.length} of 5 traits. Review what is missing and try another set.`);
  }

  async function shareScore() {
    try {
      await navigator.clipboard.writeText(scoreText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch { setNotice('Copy is unavailable in this browser.'); }
  }

  return <div className="app-shell">
    <header className="topbar">
      <a className="brand-lockup" href="#main" aria-label="Collector home">
        <img className="brand-mark" src="/assets/collector/branding/wordmark.png" alt="Collector" />
        <span className="brand-divider" />
        <span className="brand-caption">DAILY PUZZLE HUB</span>
      </a>
      <div className="header-right"><span className="header-date">{displayUtcDate(day.date, { month: 'short', day: 'numeric' })} · UTC</span>
        <button className="icon-button help-button" onClick={() => setHelpOpen((open) => !open)} aria-expanded={helpOpen} aria-controls="help-panel" aria-label="How to play">?</button>
      </div>
    </header>
    {helpOpen && <aside className="help-panel" id="help-panel"><strong>How to play</strong><p>Type three different answers. Together, they must match all five traits. Submit to see what you covered.</p><p>Three rounds make today’s cabinet. Progress saves in this browser and turns over at midnight UTC.</p></aside>}

    <main id="main" className="main-layout">
      <section className="game-column" aria-label="Daily Collector game">
        <div className="game-heading">
          <div><p className="eyebrow">TODAY’S COLLECTION</p><h1>Three clues. Three finds.</h1></div>
          <div className="daily-stats"><span><b>{attemptsToday}</b> {attemptsToday === 1 ? 'attempt' : 'attempts'}</span><span className="stat-dot">·</span><span><b>{streak}</b> day streak</span></div>
        </div>

        <nav className="round-nav" aria-label="Daily rounds">
          {day.rounds.map((round, index) => {
            const item = getRoundProgress(saved, day.date, round.id);
            return <button key={round.id} className={`round-tab ${activeIndex === index ? 'active' : ''} ${item.solved ? 'done' : ''}`} onClick={() => selectRound(index)} aria-current={activeIndex === index ? 'step' : undefined}>
              <span className="round-number">{item.solved ? '✓' : `${index + 1}/3`}</span><span className="round-topic">{topicById.get(round.topicId)!.category}</span>
            </button>;
          })}
        </nav>

        <section className="question-card" aria-labelledby="question-title">
          <div className="question-topline"><span className="category-label">{topic.category} · {pluralAnswerType(topic.answerType)}</span><span className="progress-label">ROUND {activeIndex + 1} / 3</span></div>
          <h2 id="question-title">{activeRound.title}</h2><p className="question-prompt">{activeRound.prompt}</p>
          <div className="trait-box"><div className="trait-heading"><span>FIVE TRAITS</span>{progress.attempts > 0 && <span>{progress.matchedTraitIds.length}/5 matched last try</span>}</div>
            <ul className="trait-list">{traits.map((trait, index) => {
              const missing = progress.missingTraitIds.includes(trait.id) && !solved;
              const matched = progress.matchedTraitIds.includes(trait.id);
              return <li key={trait.id} className={`${missing ? 'trait-missing' : ''} ${matched && !missing ? 'trait-matched' : ''}`}><span>{matched ? '✓' : String(index + 1).padStart(2, '0')}</span>{trait.label}</li>;
            })}</ul>
          </div>

          <form className="guess-form" onSubmit={(event) => { event.preventDefault(); submitGuess(); }}>
            <fieldset disabled={solved}>
              <legend>YOUR THREE ANSWERS</legend>
              {inputs.map((value, index) => <label className="answer-field" key={index}><span>{index + 1}</span><input value={value} onChange={(event) => setInputs((current) => current.map((item, slot) => slot === index ? event.target.value : item))} placeholder={`${topic.answerType} ${index + 1}`} autoComplete="off" autoCapitalize="words" spellCheck="false" aria-label={`${topic.answerType} answer ${index + 1}`} /></label>)}
            </fieldset>
            <button className="submit-button" type="submit" disabled={solved}> {solved ? 'ROUND COLLECTED' : 'SUBMIT GUESS'} <span aria-hidden="true">→</span></button>
          </form>

          {notice && <p className={`feedback-banner ${solved ? 'success' : ''}`} role="status" aria-live="polite">{notice}</p>}
          {solved && <section className="reveal-panel" aria-labelledby="reveal-heading"><div className="reveal-head"><span className="pixel-sparkle" aria-hidden="true">✦</span><div><p>COLLECTED IN {progress.attempts} {progress.attempts === 1 ? 'TRY' : 'TRIES'}</p><h3 id="reveal-heading">The facts behind your finds</h3></div></div>
            <div className="fact-list">{progress.answerIds.map((id) => {
              const answer = topic.answers.find((candidate) => candidate.id === id)!;
              const facts = traits.filter((trait) => answer.facts[trait.id]);
              return <article key={id} className="answer-facts"><h4>{answer.canonical}</h4>{facts.map((trait) => <p key={trait.id}><b>{trait.label}:</b> {answer.facts[trait.id].text} <a href={answer.facts[trait.id].source} target="_blank" rel="noreferrer">Source ↗</a></p>)}</article>;
            })}</div>
            {activeIndex < 2 ? <button className="next-button" onClick={() => selectRound(activeIndex + 1)}>NEXT ROUND <span>→</span></button> : solvedCount === 3 ? <p className="all-done">All three rounds collected. Your daily scorecard is ready below.</p> : null}
          </section>}
        </section>
      </section>

      <aside className="cabinet-column" aria-label="Collected answers">
        <div className="cabinet-heading"><div><p className="eyebrow">YOUR FINDS</p><h2>Collection cabinet</h2></div><img src="/assets/collector/symbols/chest.png" alt="" /></div>
        <div className="cabinet" aria-live="polite"><div className="cabinet-crown" />{[0, 1, 2].map((shelf) => {
          const items = cabinetItems.slice(shelf * 3, shelf * 3 + 3);
          return <div className="cabinet-shelf" key={shelf}>{items.length ? items.map((answer, index) => <div className="cabinet-item" key={`${answer.id}-${shelf}`} style={{ animationDelay: `${index * 90}ms` }}><img src="/assets/collector/symbols/gem.png" alt="" /><span>{answer.canonical}</span></div>) : <div className="cabinet-empty"><span>✧</span><small>{shelf === 0 ? 'Your first finds go here' : 'A shelf waiting to be filled'}</small></div>}</div>;
        })}<div className="cabinet-base"><span>{solvedCount} / 3 ROUNDS COLLECTED</span></div></div>
        <div className="score-panel"><div><span className="score-icon">✦</span><span><b>{solvedCount} of 3</b><small>rounds complete</small></span></div><button onClick={shareScore} disabled={solvedCount === 0}>{copied ? 'COPIED!' : 'SHARE SCORE'}</button></div>
        <pre className="score-preview" aria-label="Spoiler-free scorecard">{scoreText}</pre>
      </aside>
    </main>
    <footer className="site-footer"><span>COLLECTOR · DAILY PUZZLE HUB</span><span>Progress saves on this device · New cabinet at 00:00 UTC</span></footer>
  </div>;
}

export default App;

function pluralAnswerType(value: string): string {
  if (value === 'country') return 'countries';
  return `${value}s`;
}
