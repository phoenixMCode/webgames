import { useEffect, useMemo, useState } from 'react';
import { attributes, coveredAttributeIds, entities, missingAttributeIds, puzzleForUtcDate, puzzles, trioKey, displayUtcDate } from './games/collector/rules';
import { consecutiveSolvedDays, getPuzzleProgress, loadProgress, saveProgress, utcDateToday } from './lib/progress';
import type { PuzzleProgress, SavedProgress } from './types';

const icon = (name: string) => `/assets/collector/icons/${name}.png`;

function App() {
  const today = utcDateToday();
  const livePuzzle = puzzleForUtcDate(today);
  const puzzle = livePuzzle ?? puzzles[0];
  const practiceMode = !livePuzzle;
  const [saved, setSaved] = useState<SavedProgress>(() => loadProgress());
  const initial = getPuzzleProgress(saved, puzzle.id);
  const [selectedIds, setSelectedIds] = useState<string[]>(initial.solved ? initial.solutionIds : []);
  const [notice, setNotice] = useState(initial.lastMissingAttributeIds.length
    ? `That trio missed ${initial.lastMissingAttributeIds.map((id) => attributes.find((attribute) => attribute.id === id)?.label).join(', ')}. Change one or more planets to try again.`
    : '');
  const [copied, setCopied] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [surveyChoice, setSurveyChoice] = useState('');
  const [replayChoice, setReplayChoice] = useState('');
  const [feedbackCopied, setFeedbackCopied] = useState(false);

  const progress = getPuzzleProgress(saved, puzzle.id);
  const isSolved = progress.solved;
  const selectedCovered = useMemo(() => coveredAttributeIds(selectedIds), [selectedIds]);
  const missingNow = useMemo(() => missingAttributeIds(selectedIds, puzzle.requiredAttributeIds), [selectedIds, puzzle.requiredAttributeIds]);
  const requiredAttributes = puzzle.requiredAttributeIds.map((id) => attributes.find((attribute) => attribute.id === id)!).filter(Boolean);
  const streak = practiceMode ? 0 : consecutiveSolvedDays(saved, puzzles, puzzle.date);
  const dayIndex = puzzles.findIndex((candidate) => candidate.id === puzzle.id) + 1;
  const displayDate = displayUtcDate(puzzle.date);
  const shareText = `COLLECTOR · ${displayDate}\n${isSolved ? `Solved in ${progress.attempts} ${progress.attempts === 1 ? 'try' : 'tries'}` : 'Still collecting'}\n${requiredAttributes.map((attribute) => selectedCovered.has(attribute.id) ? '■' : '□').join(' ')}\n${streak > 0 ? `🔥 ${streak} day streak` : ''}`.trim();

  useEffect(() => {
    saveProgress(saved);
  }, [saved]);

  function updatePuzzleProgress(next: PuzzleProgress) {
    setSaved((current) => ({
      ...current,
      puzzles: { ...current.puzzles, [puzzle.id]: next },
    }));
  }

  function toggleEntity(entityId: string) {
    if (isSolved) return;
    setNotice('');
    if (progress.lastMissingAttributeIds.length > 0) {
      updatePuzzleProgress({ ...progress, lastMissingAttributeIds: [] });
    }
    setSelectedIds((current) => {
      if (current.includes(entityId)) return current.filter((id) => id !== entityId);
      if (current.length >= 3) return current;
      return [...current, entityId];
    });
  }

  function submitTrio() {
    if (selectedIds.length !== 3 || isSolved) return;
    const key = trioKey(selectedIds);
    if (progress.submittedSets.includes(key)) {
      setNotice('You already tried that trio. Change one planet before submitting again.');
      return;
    }

    const missing = missingAttributeIds(selectedIds, puzzle.requiredAttributeIds);
    const next: PuzzleProgress = {
      ...progress,
      attempts: progress.attempts + 1,
      submittedSets: [...progress.submittedSets, key],
      solved: missing.length === 0,
      solutionIds: missing.length === 0 ? [...selectedIds] : [],
      lastMissingAttributeIds: missing,
    };
    updatePuzzleProgress(next);
    if (missing.length === 0) {
      setNotice('Every tag is covered. The cabinet opens.');
    } else {
      const missingNames = missing.map((id) => attributes.find((attribute) => attribute.id === id)?.label).filter(Boolean).join(', ');
      setNotice(`Not quite. The missing ${missing.length === 1 ? 'tag is' : 'tags are'} ${missingNames}. Deselect a planet, then choose a replacement.`);
    }
  }

  async function shareScore() {
    try {
      await navigator.clipboard.writeText(shareText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      setNotice('Clipboard access is unavailable here. You can select and copy the scorecard text below.');
    }
  }

  async function copyPlaytestFeedback() {
    const feedback = [
      `COLLECTOR PLAYTEST · ${displayDate}`,
      `Result: solved in ${progress.attempts} ${progress.attempts === 1 ? 'try' : 'tries'}`,
      `Round feel: ${surveyChoice || 'not answered'}`,
      `Play again: ${replayChoice || 'not answered'}`,
    ].join('\n');
    try {
      await navigator.clipboard.writeText(feedback);
      setFeedbackCopied(true);
      window.setTimeout(() => setFeedbackCopied(false), 2200);
    } catch {
      setNotice('Clipboard access is unavailable here. You can still send the spoiler-free scorecard.');
    }
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand-lockup" href="#main" aria-label="Daily Puzzle Hub, Collector home">
          <img className="brand-mark" src="/assets/collector/branding/wordmark.png" alt="Collector" />
          <span className="brand-divider" />
          <span className="brand-caption">DAILY PUZZLE HUB</span>
        </a>
        <div className="topbar-actions">
          <div className="playtest-chip"><span className="live-dot" /> LOCAL PLAYTEST</div>
          <button className="icon-button help-button" onClick={() => setHelpOpen((open) => !open)} aria-expanded={helpOpen} aria-controls="help-panel" aria-label="How to play">
            <img src={icon('help')} alt="" />
          </button>
        </div>
      </header>

      {helpOpen && (
        <aside className="help-panel" id="help-panel">
          <div className="help-heading"><img src="/assets/collector/symbols/lightbulb.png" alt="" /><h2>How the cabinet works</h2></div>
          <ol>
            <li>Choose exactly three different planets.</li>
            <li>Together, they must match all five tags.</li>
            <li>Missed tags stay visible. Swap a planet and try a new trio.</li>
          </ol>
          <p>Your streak and attempts stay in this browser. The daily cabinet turns over at 00:00 UTC.</p>
        </aside>
      )}

      <main id="main" className="main-layout">
        <section className="hero-card" aria-labelledby="hero-title">
          <div className="hero-art" aria-hidden="true" />
          <div className="hero-copy">
            <div className="eyebrow"><span className="eyebrow-line" />COLLECTOR · PLAYTEST {String(dayIndex).padStart(2, '0')} / 07</div>
            <h1 id="hero-title">A small universe.<br /><em>Three perfect finds.</em></h1>
            <p>Build a set of three planets that covers every tag in today’s cabinet.</p>
            <div className="hero-meta">
              <span><img src={icon('calendar')} alt="" />{practiceMode ? 'Practice cabinet' : displayDate}</span>
              <span className="meta-separator" aria-hidden="true">·</span>
              <span><img src={icon('clock')} alt="" />about 2 min</span>
            </div>
          </div>
          <div className="hero-stamp" aria-hidden="true"><img src="/assets/collector/symbols/chest.png" alt="" /><span>OPEN<br />THE<br />VAULT</span></div>
        </section>

        {practiceMode && <div className="practice-note" role="status"><img src="/assets/collector/symbols/document.png" alt="" /> The seven-day playtest window has passed. This is a practice round; it won’t change your streak.</div>}

        <section className="puzzle-section" aria-labelledby="puzzle-title">
          <div className="section-heading">
            <div>
              <div className="section-kicker">TODAY’S CHALLENGE <span>NO. {String(dayIndex).padStart(2, '0')}</span></div>
              <h2 id="puzzle-title">{puzzle.title}</h2>
            </div>
            <div className="stats-strip" aria-label={`${progress.attempts} attempts, ${streak} day streak`}>
              <div className="stat-item"><img src={icon('undo')} alt="" /><strong>{progress.attempts}</strong><span>tries</span></div>
              <span className="stat-rule" />
              <div className="stat-item"><img src={icon('flame')} alt="" /><strong>{streak}</strong><span>streak</span></div>
            </div>
          </div>

          <div className="target-panel">
            <div className="target-heading">
              <div className="target-title"><img src="/assets/collector/symbols/tag.png" alt="" /><div><h3>Five tags to collect</h3><p>Each planet can cover more than one.</p></div></div>
              <div className="coverage-count" aria-live="polite"><strong>{requiredAttributes.filter((attribute) => selectedCovered.has(attribute.id)).length}</strong><span> / {requiredAttributes.length} covered</span></div>
            </div>
            <ul className="tag-list" aria-label="Required tags">
              {requiredAttributes.map((attribute, index) => {
                const isCovered = selectedCovered.has(attribute.id);
                const isMissing = progress.lastMissingAttributeIds.includes(attribute.id) && selectedIds.length === 3;
                return <li className={`tag-pill ${isCovered ? 'is-covered' : ''} ${isMissing ? 'is-missing' : ''}`} key={attribute.id}>
                  <span className="tag-number">{isCovered ? '✓' : String(index + 1).padStart(2, '0')}</span>
                  <span>{attribute.label}</span>
                </li>;
              })}
            </ul>
          </div>

          <div className="pick-head">
            <div><h3>Choose your planets</h3><p>Pick three distinct cards. Their facts combine.</p></div>
            <div className="pick-counter" aria-live="polite"><span>{selectedIds.length}</span><b>/ 3</b><i>selected</i></div>
          </div>

          <div className="selection-tray" aria-label="Your three picks">
            {[0, 1, 2].map((slot) => {
              const entity = entities.find((candidate) => candidate.id === selectedIds[slot]);
              return <div className={`selection-slot ${entity ? 'slot-filled' : ''}`} key={slot}>
                <span className="slot-index">{String(slot + 1).padStart(2, '0')}</span>
                {entity ? <><img src={entity.image} alt="" /><strong>{entity.name}</strong><button className="slot-remove" onClick={() => toggleEntity(entity.id)} disabled={isSolved} aria-label={`Remove ${entity.name}`}>×</button></> : <span className="slot-empty">Choose a planet</span>}
              </div>;
            })}
            <button className="submit-button" onClick={submitTrio} disabled={selectedIds.length !== 3 || isSolved}>
              <span>{isSolved ? 'CABINET OPEN' : 'CHECK MY SET'}</span><img src={icon(isSolved ? 'check' : 'chevron-right')} alt="" />
            </button>
          </div>

          {notice && <div className={`feedback-banner ${isSolved ? 'feedback-success' : ''}`} role="status" aria-live="polite"><span className="feedback-icon">{isSolved ? '✦' : '↗'}</span><p>{notice}</p></div>}

          <div className="planet-grid" role="group" aria-label="Planet cards">
            {entities.map((entity, index) => {
              const selected = selectedIds.includes(entity.id);
              const disabled = isSolved || (!selected && selectedIds.length >= 3);
              return <button
                className={`planet-card ${selected ? 'planet-selected' : ''} ${disabled && !selected ? 'planet-locked' : ''}`}
                key={entity.id}
                onClick={() => toggleEntity(entity.id)}
                aria-pressed={selected}
                aria-label={`${entity.name}${selected ? ', selected' : ''}${disabled && !selected ? ', deselect a planet first' : ''}`}
                disabled={disabled}
                style={{ '--card-order': index } as React.CSSProperties}
              >
                <span className="planet-card-number">{String(index + 1).padStart(2, '0')}</span>
                <span className="planet-art-wrap"><img className="planet-art" src={entity.image} alt="" /></span>
                <span className="planet-name">{entity.name}</span>
                <span className="planet-state" aria-hidden="true">{selected ? 'IN YOUR SET' : 'ADD TO SET'}</span>
                <span className="selected-check" aria-hidden="true">✓</span>
              </button>;
            })}
          </div>

          {!isSolved && selectedIds.length === 3 && missingNow.length > 0 && (
            <p className="live-hint"><img src="/assets/collector/symbols/magnifier.png" alt="" /> Your current three cover {requiredAttributes.length - missingNow.length} of {requiredAttributes.length} tags. Check the uncovered ones above.</p>
          )}

          {isSolved && (
            <section className="reveal-card" aria-labelledby="reveal-title">
              <div className="reveal-topline"><span>THE CABINET IS OPEN</span><span>ROUND {String(dayIndex).padStart(2, '0')}</span></div>
              <div className="reveal-body">
                <div className="reveal-celebration collector-treasure-reveal" key={progress.attempts} aria-hidden="true" />
                <div className="reveal-heading"><div className="reveal-kicker">A VERY GOOD FIND</div><h2 id="reveal-title">All five, accounted for.</h2><p>You covered every tag in {progress.attempts} {progress.attempts === 1 ? 'try' : 'tries'}.</p></div>
              </div>
              <div className="fact-receipts">
                {selectedIds.map((entityId) => {
                  const entity = entities.find((candidate) => candidate.id === entityId)!;
                  const matchingFacts = requiredAttributes.filter((attribute) => entity.facts[attribute.id]);
                  return <article className="fact-receipt" key={entity.id}>
                    <div className="receipt-planet"><img src={entity.image} alt="" /><h3>{entity.name}</h3></div>
                    <div className="receipt-facts">{matchingFacts.length ? matchingFacts.map((attribute) => <p key={attribute.id}><span className="fact-check">✓</span><span><b>{attribute.label}.</b> {entity.facts[attribute.id].text} <a href={entity.facts[attribute.id].source} target="_blank" rel="noreferrer">NASA source <span aria-hidden="true">↗</span></a></span></p>) : <p><span className="fact-check">✓</span><span>{entity.name} was your third distinct planet in the set.</span></p>}</div>
                  </article>;
                })}
              </div>
              <div className="share-row">
                <div className="scorecard-preview" aria-label="Spoiler-free share card"><span>COLLECTOR · {displayDate}</span><strong>{requiredAttributes.map((attribute) => selectedCovered.has(attribute.id) ? '■' : '□').join(' ')}</strong><small>Solved in {progress.attempts}</small></div>
                <div className="share-actions"><button className="share-button" onClick={shareScore}><img src={icon('copy')} alt="" />{copied ? 'COPIED' : 'COPY SCORECARD'}</button><span>Planet names stay private.</span></div>
              </div>
              <div className="survey-row">
                <div className="survey-question"><span>How did this round feel?</span><div className="survey-options">{['Easy', 'Just right', 'Tricky'].map((choice) => <button className={surveyChoice === choice ? 'survey-chosen' : ''} key={choice} onClick={() => setSurveyChoice(choice)} aria-pressed={surveyChoice === choice}>{choice}</button>)}</div></div>
                <div className="survey-question"><span>Play again tomorrow?</span><div className="survey-options">{['Yes', 'Maybe', 'No'].map((choice) => <button className={replayChoice === choice ? 'survey-chosen' : ''} key={choice} onClick={() => setReplayChoice(choice)} aria-pressed={replayChoice === choice}>{choice}</button>)}</div></div>
                <div className="feedback-export"><small>Feedback stays in this page.</small><button onClick={copyPlaytestFeedback}>{feedbackCopied ? 'COPIED' : 'COPY FEEDBACK'}</button></div>
              </div>
            </section>
          )}
        </section>

        <footer className="site-footer">
          <div className="footer-mark"><img src="/assets/collector/symbols/gem.png" alt="" /><span>COLLECTOR</span></div>
          <p>Small puzzles, curious worlds. <span>·</span> Facts linked to NASA.</p>
          <span className="footer-local">PROGRESS SAVED IN THIS BROWSER</span>
        </footer>
      </main>
    </div>
  );
}

export default App;
