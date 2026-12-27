import { expect, test, type Page } from '@playwright/test';

async function chooseGame(page: Page, game: 'Collector' | 'Domino' | 'Footnote') {
  await page.getByRole('button', { name: 'Choose game' }).click();
  const item = page.getByRole('menuitemradio', { name: new RegExp(game) });
  await expect(item).toBeVisible();
  await item.click({ force: true });
}

async function assertNoPageScroll(page: Page) {
  const size = await page.evaluate(() => {
    window.scrollTo(0, 400);
    return { y: window.scrollY, root: document.documentElement.scrollHeight, body: document.body.scrollHeight, viewport: innerHeight };
  });
  expect(size.y).toBe(0);
  expect(size.root).toBeLessThanOrEqual(size.viewport);
  expect(size.body).toBeLessThanOrEqual(size.viewport);
}

async function assertQuestionFits(page: Page) {
  const geometry = await page.locator('.question-card').evaluate((card) => ({ client: card.clientHeight, scroll: card.scrollHeight, rect: card.getBoundingClientRect().toJSON() }));
  expect(geometry.scroll).toBeLessThanOrEqual(geometry.client + 2);
  expect(geometry.rect.top).toBeGreaterThanOrEqual(0);
  expect(geometry.rect.bottom).toBeLessThanOrEqual(await page.evaluate(() => innerHeight));
}

async function inspectCompletedResultPages(page: Page, game: 'Domino' | 'Footnote') {
  for (const viewport of [{ width: 390, height: 844 }, { width: 390, height: 520 }, { width: 1280, height: 720 }]) {
    await page.setViewportSize(viewport);
    await page.reload();
    await chooseGame(page, game);
    await expect(page.locator('.result-review')).toBeVisible();
    const totalPages = Number((await page.locator('.result-page-count').innerText()).split('/')[1].trim());
    for (let pageIndex = 1; pageIndex <= totalPages; pageIndex += 1) {
      await assertNoPageScroll(page);
      const cardGeometry = await page.locator('.question-card').evaluate((card) => ({ client: card.clientHeight, scroll: card.scrollHeight, rect: card.getBoundingClientRect().toJSON() }));
      expect(cardGeometry.scroll).toBeLessThanOrEqual(cardGeometry.client + 2, `${game} result page ${pageIndex}/${totalPages} card overflow: ${JSON.stringify(cardGeometry)} at ${viewport.width}x${viewport.height}`);
      expect(cardGeometry.rect.top).toBeGreaterThanOrEqual(0);
      expect(cardGeometry.rect.bottom).toBeLessThanOrEqual(await page.evaluate(() => innerHeight));
      const geometry = await page.locator('.result-review').evaluate((panel) => {
        const rect = panel.getBoundingClientRect();
        const content = panel.querySelector<HTMLElement>('.result-review-content')!;
        return { top: rect.top, bottom: rect.bottom, viewport: innerHeight, contentHeight: content.clientHeight, contentScroll: content.scrollHeight };
      });
      expect(geometry.top).toBeGreaterThanOrEqual(0);
      expect(geometry.bottom).toBeLessThanOrEqual(geometry.viewport);
      expect(geometry.contentScroll).toBeLessThanOrEqual(geometry.contentHeight + 2);
      if (pageIndex < totalPages) await page.locator('.result-review-nav button:last-child').evaluate((button: HTMLButtonElement) => button.click());
    }
  }
}

async function waitForEarnedReveal(page: Page, flowKey: string, date: string, resultSelector: string) {
  let state: { revealAt: number; transitionUntil: number } | undefined;
  await expect.poll(async () => {
    state = await page.evaluate(([key, day]) => JSON.parse(localStorage.getItem(key) ?? '{}')[day], [flowKey, date]);
    return state?.revealAt ?? 0;
  }, { timeout: 1000 }).toBeGreaterThan(0);
  const revealAt = state!.revealAt;
  const transitionUntil = state!.transitionUntil;
  expect(transitionUntil - revealAt).toBe(1700);
  await page.clock.pauseAt(new Date(revealAt));
  await expect(page.locator(resultSelector)).toBeVisible();
  await assertNoPageScroll(page);
  if (page.viewportSize()?.width === 390) {
    const result = await page.locator(resultSelector).boundingBox();
    const viewportHeight = await page.evaluate(() => innerHeight);
    expect(result).not.toBeNull();
    expect(result!.y).toBeGreaterThanOrEqual(0);
    expect(result!.y + result!.height).toBeLessThanOrEqual(viewportHeight);
  }
}

async function startWithCountdown(page: Page, name: RegExp, flowKey: string, date = '2026-12-25') {
  await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now() + 10_000)));
  const startButton = page.getByRole('button', { name });
  await expect(startButton).toBeVisible({ timeout: 20_000 });
  await startButton.click();
  const before = await page.evaluate(([key, day]) => JSON.parse(localStorage.getItem(key) ?? '{}')[day], [flowKey, date]);
  expect(before).toMatchObject({ phase: 'countdown', countdownUntil: expect.any(Number) });
  expect(before.deadlineAt).toBeUndefined();
  await page.clock.pauseAt(new Date(before.countdownUntil - 1000));
  await expect(page.locator('.launch-countdown')).toBeVisible();
  await expect(page.locator('.launch-countdown')).toHaveAttribute('aria-label', /Prompt begins in 1 second/);
  await expect(page.locator('.question-card h2')).toBeHidden();
  await page.clock.pauseAt(new Date(before.countdownUntil));
  await expect(page.locator('.launch-countdown')).toHaveCount(0);
  await expect(page.getByRole('timer')).toHaveAttribute('aria-label', '60 seconds remaining');
  await expect(page.locator('.question-card input').first()).toBeVisible();
  await assertNoPageScroll(page);
  if (page.viewportSize()?.width === 390) {
    const controls = await page.locator('.question-card input:visible, .question-card .submit-button:visible').evaluateAll((elements) => elements.map((element) => { const rect = element.getBoundingClientRect(); return { top: rect.top, bottom: rect.bottom }; }));
    const viewportHeight = await page.evaluate(() => innerHeight);
    expect(controls.length).toBeGreaterThan(1);
    expect(controls.every((rect) => rect.top >= 0 && rect.bottom <= viewportHeight), 'phone prompt input and submit should be in the viewport').toBe(true);
  }
}

async function advanceThroughCountdown(page: Page) {
  const saved = await page.evaluate(() => {
    for (const key of ['daily-puzzle-hub.collector.flow.v1','daily-puzzle-hub.domino.flow.v2','daily-puzzle-hub.footnote.flow.v2']) {
      const store = JSON.parse(localStorage.getItem(key) ?? '{}') as Record<string, { phase?: string; transitionUntil?: number }>;
      const flow = Object.values(store).find((candidate) => candidate.phase === 'feedback');
      if (flow) return flow;
    }
    return {};
  });
  await page.clock.pauseAt(new Date(saved.transitionUntil + 1));
  await expect(page.locator('.launch-countdown')).toBeVisible();
  await expect(page.locator('.question-card h2')).toBeHidden();
  const countdown = await page.evaluate(() => {
    for (const key of ['daily-puzzle-hub.collector.flow.v1','daily-puzzle-hub.domino.flow.v2','daily-puzzle-hub.footnote.flow.v2']) {
      const store = JSON.parse(localStorage.getItem(key) ?? '{}') as Record<string, { phase?: string; countdownUntil?: number }>;
      const flow = Object.values(store).find((candidate) => candidate.phase === 'countdown');
      if (flow) return flow;
    }
    return {};
  });
  await page.clock.pauseAt(new Date(countdown.countdownUntil));
  await expect(page.getByRole('timer')).toHaveAttribute('aria-label', '60 seconds remaining');
  await assertNoPageScroll(page);
}

async function finishLastTransition(page: Page, flowKey: string, date: string) {
  const flow = await page.evaluate(([key, day]) => JSON.parse(localStorage.getItem(key) ?? '{}')[day], [flowKey, date]);
  await page.clock.pauseAt(new Date(flow.transitionUntil + 1));
}

async function enterCollectorRound(page: Page, answers: [string, string, string], next: boolean) {
  const fields = page.getByRole('textbox');
  for (let index = 0; index < 3; index += 1) await fields.nth(index).fill(answers[index]);
  await page.getByRole('button', { name: /submit and score/i }).click();
  await waitForEarnedReveal(page, 'daily-puzzle-hub.collector.flow.v1', '2026-12-25', '.compact-result');
  await page.clock.runFor(560);
  await expect(page.locator('.daily-stats b').first()).not.toHaveText('0');
  if (next) { await advanceThroughCountdown(page); await expect(page.getByRole('button', { name: /play the daily/i })).toHaveCount(0); }
}

async function prepare(page: Page, date = '2026-12-25T12:00:00Z') {
  await page.clock.install({ time: new Date(date) });
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  const dialog = page.getByRole('dialog');
  if (await dialog.count()) await dialog.getByRole('button', { name: /got it/i }).click();
  await assertNoPageScroll(page);
}

test('each pre-start game shell, picker, tutorial, and settings stay fixed and keep daily clues out of the DOM', async ({ page }) => {
  await prepare(page);
  const games = [
    { name: 'Collector' as const, forbidden: ['A European route', 'eu-member', 'landlocked'] },
    { name: 'Domino' as const, forbidden: ['A route through the inner system', 'Mercury', 'Venus'] },
    { name: 'Footnote' as const, forbidden: ['In one city', 'Eiffel Tower', 'Louvre Museum'] },
  ];
  for (const game of games) {
    await chooseGame(page, game.name);
    const firstVisitHelp = page.getByRole('dialog', { name: `How to play ${game.name}` });
    if (await firstVisitHelp.count()) await firstVisitHelp.getByRole('button', { name: /got it/i }).click();
    await page.getByRole('button', { name: 'Choose game' }).click();
    await expect(page.getByRole('menu', { name: 'Choose a daily game' })).toBeVisible();
    await assertNoPageScroll(page);
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Settings' }).click();
    await expect(page.getByRole('dialog', { name: 'Settings' })).toBeVisible();
    await assertNoPageScroll(page);
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'How to play' }).click();
    await expect(page.getByRole('dialog', { name: `How to play ${game.name}` })).toBeVisible();
    await assertNoPageScroll(page);
    await page.keyboard.press('Escape');
    const text = await page.locator('body').textContent();
    for (const clue of game.forbidden) expect(text).not.toContain(clue);
    await assertNoPageScroll(page);
  }
});

test('Collector starts once and automatically scores three timed rounds into a spoiler-free daily total', async ({ page }) => {
  test.setTimeout(60_000);
  await prepare(page);
  await expect(page.getByRole('button', { name: /start collecting/i })).toBeVisible();
  await startWithCountdown(page, /start collecting/i, 'daily-puzzle-hub.collector.flow.v1');
  await expect(page.getByRole('timer')).toHaveAttribute('aria-label', '60 seconds remaining');
  await expect(page.getByRole('button', { name: /start collecting/i })).toHaveCount(0);
  await enterCollectorRound(page, ['France','Germany','Austria'], true);
  await expect(page.getByRole('heading', { name: 'Worlds in one system' })).toBeVisible();
  await enterCollectorRound(page, ['Mercury','Venus','Jupiter'], true);
  await expect(page.getByRole('heading', { name: 'Across old stone roads' })).toBeVisible();
  await enterCollectorRound(page, ['Pyramids of Giza','Colosseum','Great Wall of China'], false);
  await finishLastTransition(page, 'daily-puzzle-hub.collector.flow.v1', '2026-12-25');
  await expect(page.getByRole('region', { name: 'Cumulative score' })).toContainText('points');
  await expect(page.getByRole('region', { name: 'Cumulative score' })).not.toContainText('/');
  await expect(page.getByRole('region', { name: 'Cumulative score' })).toContainText('3 of 3 rounds scored');
  await expect(page.getByRole('region', { name: 'Collector score and discovery review' })).toBeVisible();
  await expect(page.locator('.review-round-total')).toHaveCount(3);
  await expect(page.locator('.result-review-content')).toContainText('DAILY TOTAL');
  await assertNoPageScroll(page);
  await assertQuestionFits(page);
  const collectorShare = await page.locator('.score-panel button').boundingBox();
  expect(collectorShare).not.toBeNull();
  expect(collectorShare!.y + collectorShare!.height).toBeLessThanOrEqual(await page.evaluate(() => innerHeight));
  await expect(page.locator('.finish-stats')).toContainText('1 day streak');
  await expect(page.locator('.score-preview')).not.toContainText('France');
});

test('completed Collector results paginate every round total, score component, collected fact, and discovery without clipping', async ({ page }) => {
  test.setTimeout(150_000);
  const date = '2026-12-27';
  const flowKey = 'daily-puzzle-hub.collector.flow.v1';
  await page.setViewportSize({ width: 390, height: 520 });
  await prepare(page, `${date}T12:00:00Z`);
  await startWithCountdown(page, /start collecting/i, flowKey, date);
  const rounds: Array<[string, string, string]> = [
    ['EV', 'clock', 'Tesla Model 3'],
    ['basketball', 'tennis', 'water polo'],
    ['Finding Nemo', 'Frozen', 'Moana'],
  ];
  for (let roundIndex = 0; roundIndex < rounds.length; roundIndex += 1) {
    const fields = page.getByRole('textbox');
    for (let slot = 0; slot < 3; slot += 1) await fields.nth(slot).fill(rounds[roundIndex][slot]);
    await page.getByRole('button', { name: /submit and score/i }).click();
    await waitForEarnedReveal(page, flowKey, date, '.compact-result');
    if (roundIndex < 2) await advanceThroughCountdown(page);
  }
  await finishLastTransition(page, flowKey, date);
  await expect(page.getByRole('region', { name: 'Collector score and discovery review' })).toBeVisible();
  await expect(page.locator('.result-review-content')).toContainText('DAILY TOTAL');
  await expect(page.locator('.result-page-count')).not.toHaveText('1 / 1');

  const details = new Set<string>();
  const roundTotals = new Set<string>();
  const viewports = [{ width: 390, height: 520 }, { width: 390, height: 844 }, { width: 1280, height: 720 }];
  async function inspectCurrentPage() {
    await assertNoPageScroll(page);
    const geometry = await page.locator('.result-review').evaluate((panel) => {
      const rect = panel.getBoundingClientRect();
      const content = panel.querySelector<HTMLElement>('.result-review-content')!;
      return { top: rect.top, bottom: rect.bottom, viewport: innerHeight, contentHeight: content.clientHeight, contentScroll: content.scrollHeight, text: content.textContent };
    });
    expect(geometry.top).toBeGreaterThanOrEqual(0);
    expect(geometry.bottom, JSON.stringify(geometry)).toBeLessThanOrEqual(geometry.viewport);
    expect(geometry.contentScroll, JSON.stringify(geometry)).toBeLessThanOrEqual(geometry.contentHeight + 2);
    if (geometry.text.includes('Extra trait hits')) details.add('repeat hits');
    if (geometry.text.includes('Editorial rarity bonus')) details.add('rarity math');
    if (geometry.text.includes('Special jackpot')) details.add('jackpot');
    if (await page.locator('.result-review-content .score-equation').count()) details.add('equation');
    const totalPanel = page.locator('.result-review-content .round-total-panel');
    if (await totalPanel.count()) roundTotals.add(await totalPanel.innerText());
    if (await page.locator('.result-review-content .review-facts p').count()) details.add('selected answer facts');
    if (await page.locator('.result-review-content .review-alternative-fact').count()) details.add('alternative discoveries');
    if (await page.locator('.result-review-content .review-answer-heading').count()) details.add('collected answers');
  }
  for (const viewport of viewports) {
    await page.setViewportSize(viewport);
    await page.reload();
    await expect(page.getByRole('region', { name: 'Collector score and discovery review' })).toBeVisible();
    await expect(page.locator('.result-review-content')).toContainText('DAILY TOTAL');
    await expect(page.getByRole('button', { name: 'SHARE SCORE' })).toBeVisible();
    await expect(page.locator('.result-review-content')).not.toBeEmpty();
    const totalPages = Number((await page.locator('.result-page-count').innerText()).split('/')[1].trim());
    await inspectCurrentPage();
    if (viewport.height === 520) {
      for (let pageIndex = 1; pageIndex <= totalPages; pageIndex += 1) {
        await inspectCurrentPage();
        if (pageIndex < totalPages) {
          await page.locator('.result-review-nav button:last-child').evaluate((button: HTMLButtonElement) => button.click());
          await expect(page.locator('.result-page-count')).toHaveText(`${pageIndex + 1} / ${totalPages}`);
          await expect(page.locator('.result-review-content')).not.toBeEmpty();
        }
      }
      await expect(page.locator('.result-review-heading h3')).toContainText('Another verified find');
    } else {
      for (let pageIndex = 1; pageIndex < totalPages; pageIndex += 1) await page.locator('.result-review-nav button:last-child').evaluate((button: HTMLButtonElement) => button.click());
      await expect(page.locator('.result-page-count')).toHaveText(`${totalPages} / ${totalPages}`);
      await inspectCurrentPage();
    }
  }
  expect(roundTotals.size).toBe(3);
  expect([...details]).toEqual(expect.arrayContaining(['repeat hits', 'rarity math', 'jackpot', 'equation', 'selected answer facts', 'alternative discoveries', 'collected answers']));
});

test('Collector preserves a live deadline and draft across reload and scores the timeout exactly once', async ({ page }) => {
  await prepare(page);
  await startWithCountdown(page, /start collecting/i, 'daily-puzzle-hub.collector.flow.v1');
  const input = page.getByRole('textbox').first();
  await input.fill('Atlantis');
  const savedBefore = await page.evaluate(() => JSON.parse(localStorage.getItem('daily-puzzle-hub.collector.v3') ?? 'null'));
  const deadline = savedBefore.days['2026-12-25']['geo-01'].deadlineAt;
  await page.reload();
  await expect(page.getByRole('textbox').first()).toHaveValue('Atlantis');
  const savedAfter = await page.evaluate(() => JSON.parse(localStorage.getItem('daily-puzzle-hub.collector.v3') ?? 'null'));
  expect(savedAfter.days['2026-12-25']['geo-01'].deadlineAt).toBe(deadline);
  await page.clock.runFor(62_000);
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('daily-puzzle-hub.collector.v3') ?? 'null'));
  expect(stored.days['2026-12-25']['geo-01'].score).toBe(0);
  expect(stored.days['2026-12-25']['geo-01'].submitted).toBe(true);
  expect(stored.days['2026-12-25']['sci-01']?.submitted).not.toBe(true);
});

test("today's everyday round locks a full-trait Tesla answer for a one-time Special jackpot", async ({ page }) => {
  test.setTimeout(60_000);
  const date = '2026-12-27';
  const flowKey = 'daily-puzzle-hub.collector.flow.v1';
  await prepare(page, `${date}T12:00:00Z`);
  await startWithCountdown(page, /start collecting/i, flowKey, date);
  const fields = page.getByRole('textbox');
  await fields.nth(0).fill('EV');
  await expect(fields.nth(0)).toHaveValue('EV');
  await fields.nth(1).fill('clock');
  await fields.nth(2).fill('Tesla Model 3');
  await expect(page.locator('.round-score-breakdown, .jackpot-bonus')).toHaveCount(0);
  await page.getByRole('button', { name: /submit and score/i }).click();
  await waitForEarnedReveal(page, flowKey, date, '.compact-result');
  await expect(page.locator('.round-score-breakdown .jackpot-bonus')).toContainText('Tesla Model 3');
  await page.clock.runFor(600);
  await expect(page.locator('.round-total-panel strong')).toContainText('44 points');
  const saved = await page.evaluate(([key, day]) => JSON.parse(localStorage.getItem(key) ?? '{}').days?.[day]?.['gk-02-1'], ['daily-puzzle-hub.collector.v3', date]);
  expect(saved.baseScore).toBe(14);
  expect(saved.bonusScore).toBe(30);
  expect(saved.score).toBe(44);
  expect(saved.roundBreakdown.jackpotAnswerIds).toEqual(['tesla-model-3']);
  expect(saved.answerIds).toContain('electric-car');
});

test('mobile food round accepts berries, keeps unknown text, and rejects duplicate aliases before scoring', async ({ page }) => {
  test.setTimeout(60_000);
  const date = '2026-12-26';
  const flowKey = 'daily-puzzle-hub.collector.flow.v1';
  await prepare(page, `${date}T12:00:00Z`);
  await startWithCountdown(page, /start collecting/i, flowKey, date);
  const fields = page.getByRole('textbox');

  for (const [index, answer] of ['Jamaica', 'United States', 'Japan'].entries()) await fields.nth(index).fill(answer);
  await page.getByRole('button', { name: /submit and score/i }).click();
  await waitForEarnedReveal(page, flowKey, date, '.compact-result');
  await advanceThroughCountdown(page);
  const foodDeadline = await page.evaluate(([key, day]) => JSON.parse(localStorage.getItem(key) ?? '{}')[day]?.deadlineAt, [flowKey, date]);

  await fields.nth(0).fill('kiwifruit');
  await expect(fields.nth(0)).toHaveValue('kiwifruit');
  await expect(page.getByRole('listbox')).toHaveCount(0);
  await fields.nth(1).fill('strawberries');
  await fields.nth(2).fill('kiwi fruit');
  await expect(fields.nth(0)).toHaveValue('Kiwi');
  await expect(fields.nth(1)).toHaveValue('Strawberry');
  await page.getByRole('button', { name: /submit and score/i }).click();
  await expect(fields.nth(2)).toHaveValue('Kiwi');
  await expect(fields.nth(2)).toHaveAttribute('aria-invalid', 'true');
  await expect(page.locator('.feedback-banner')).toContainText('Each of your three answers must be different');

  await fields.nth(2).fill('Atlantis');
  await page.getByRole('button', { name: /submit and score/i }).click();
  await expect(page.locator('.feedback-banner')).toContainText('Check the highlighted answer fields');
  await expect(fields.nth(2)).toHaveValue('Atlantis');
  await expect(fields.nth(2)).toHaveAttribute('aria-invalid', 'true');
  await expect(fields.nth(2)).toBeFocused();

  await fields.nth(2).fill('kiwi fruit');
  await page.getByRole('button', { name: /submit and score/i }).click();
  await expect(page.locator('.feedback-banner')).toContainText('Each of your three answers must be different');
  await expect(fields.nth(0)).toBeFocused();
  const rejected = await page.evaluate(([key, day]) => JSON.parse(localStorage.getItem(key) ?? '{}')[day], [flowKey, date]);
  expect(rejected?.submitted).not.toBe(true);
  expect(rejected?.deadlineAt).toBe(foodDeadline);

  await fields.nth(1).fill('strawberries');
  await fields.nth(2).fill('berries');
  await page.getByRole('button', { name: /submit and score/i }).click();
  await waitForEarnedReveal(page, flowKey, date, '.compact-result');
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('daily-puzzle-hub.collector.v3') ?? 'null'));
  expect(saved.days[date]['gk-01-2']).toMatchObject({
    submitted: true,
    answerIds: ['fdc-2709239', 'fdc-2709283', 'mixed-berries'],
    matchedTraitIds: ['fruit', 'plant-based'],
    missingTraitIds: ['grain', 'baked', 'sweet'],
  });
});

test('a countdown survives reload and starts its 60-second deadline only when the prompt appears', async ({ page }) => {
  await prepare(page);
  await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now() + 10_000)));
  await page.getByRole('button', { name: /start collecting/i }).click();
  const before = await page.evaluate(() => JSON.parse(localStorage.getItem('daily-puzzle-hub.collector.flow.v1') ?? '{}')['2026-12-25']);
  expect(before).toMatchObject({ phase: 'countdown', countdownUntil: expect.any(Number) });
  expect(before.deadlineAt).toBeUndefined();
  await page.clock.pauseAt(new Date(before.countdownUntil - 1000));
  await page.reload();
  const restored = await page.evaluate(() => JSON.parse(localStorage.getItem('daily-puzzle-hub.collector.flow.v1') ?? '{}')['2026-12-25']);
  expect(restored.countdownUntil).toBe(before.countdownUntil);
  await expect(page.locator('.question-card h2')).toBeHidden();
  await expect(page.locator('.launch-countdown')).toBeVisible();
  await page.clock.pauseAt(new Date(before.countdownUntil));
  await expect(page.getByRole('timer')).toHaveAttribute('aria-label', '60 seconds remaining');
  const running = await page.evaluate(() => JSON.parse(localStorage.getItem('daily-puzzle-hub.collector.flow.v1') ?? '{}')['2026-12-25']);
  expect(running.phase).toBe('running');
  expect(running.deadlineAt).toBe(before.countdownUntil + 60_000);
});

test('Domino invalid entries allow retry; unknown and wrong-prefix answers keep the timer and round intact', async ({ page }) => {
  test.setTimeout(60_000);
  await prepare(page);
  await chooseGame(page, 'Domino');
  await page.getByRole('dialog', { name: 'How to play Domino' }).getByRole('button', { name: /got it/i }).click();
  await expect(page.getByRole('heading', { name: 'Name a city beginning with R' })).toHaveCount(0);
  await startWithCountdown(page, /start chain/i, 'daily-puzzle-hub.domino.flow.v2');
  await expect(page.getByRole('heading', { name: 'Name a city beginning with R' })).toBeVisible();
  const answer = page.getByRole('textbox', { name: 'Your city' });
  const submit = page.getByRole('button', { name: /lock answer/i });
  const initialFlow = await page.evaluate(() => JSON.parse(localStorage.getItem('daily-puzzle-hub.domino.flow.v2') ?? '{}')['2026-12-25']);
  const deadline = initialFlow.deadlineAt;
  await answer.fill('Atlantis');
  await answer.press('Tab');
  await submit.press('Enter');
  await expect(page.getByRole('status').filter({ hasText: 'Not accepted — try again.' })).toBeVisible();
  await expect(answer).toBeFocused();
  await expect(answer).toHaveValue('Atlantis');
  await expect(page.getByRole('timer')).toHaveAttribute('aria-label', '60 seconds remaining');
  let flow = await page.evaluate(() => JSON.parse(localStorage.getItem('daily-puzzle-hub.domino.flow.v2') ?? '{}')['2026-12-25']);
  let stored = await page.evaluate(() => JSON.parse(localStorage.getItem('daily-puzzle-hub.domino.chain.v2') ?? '{}')['2026-12-25']);
  expect(flow).toMatchObject({ phase: 'running', deadlineAt: deadline, roundIndex: 0 });
  expect(stored.rounds[0]).toMatchObject({ scored: false, score: 0, draft: 'Atlantis' });

  await answer.fill('Paris');
  await answer.press('Tab');
  await submit.press('Enter');
  await expect(page.getByRole('status').filter({ hasText: 'Not accepted — try again.' })).toBeVisible();
  await expect(answer).toBeFocused();
  flow = await page.evaluate(() => JSON.parse(localStorage.getItem('daily-puzzle-hub.domino.flow.v2') ?? '{}')['2026-12-25']);
  stored = await page.evaluate(() => JSON.parse(localStorage.getItem('daily-puzzle-hub.domino.chain.v2') ?? '{}')['2026-12-25']);
  expect(flow).toMatchObject({ phase: 'running', deadlineAt: deadline, roundIndex: 0 });
  expect(stored.rounds[0]).toMatchObject({ scored: false, score: 0, draft: 'Paris' });

  await answer.fill('Romm');
  await answer.press('Tab');
  await expect(answer).toHaveValue('Rome');
  await submit.press('Enter');
  await expect.poll(async () => page.evaluate(() => JSON.parse(localStorage.getItem('daily-puzzle-hub.domino.flow.v2') ?? '{}')['2026-12-25']?.phase)).toBe('feedback');
  stored = await page.evaluate(() => JSON.parse(localStorage.getItem('daily-puzzle-hub.domino.chain.v2') ?? '{}')['2026-12-25']);
  expect(stored.rounds[0]).toMatchObject({ answerId: 'city-17', draft: 'Rome', scored: true, score: 1, base: 1, bonus: 0, tier: 'common' });
  await page.clock.runFor(400);
  expect(await page.locator('.compact-result.chain-feedback').innerText()).toMatch(/1 points/i);
});

test('Domino keeps retrying misses free until the original deadline, then times out exactly once', async ({ page }) => {
  test.setTimeout(60_000);
  await prepare(page);
  await chooseGame(page, 'Domino');
  await page.getByRole('dialog', { name: 'How to play Domino' }).getByRole('button', { name: /got it/i }).click();
  await startWithCountdown(page, /start chain/i, 'daily-puzzle-hub.domino.flow.v2');
  const answer = page.getByRole('textbox', { name: 'Your city' });
  const submit = page.getByRole('button', { name: /lock answer/i });
  const initialFlow = await page.evaluate(() => JSON.parse(localStorage.getItem('daily-puzzle-hub.domino.flow.v2') ?? '{}')['2026-12-25']);
  const deadline = initialFlow.deadlineAt;
  for (const guess of ['Atlantis', 'Paris', 'Rubbish']) {
    await answer.fill(guess);
    await answer.press('Tab');
    await submit.press('Enter');
    await expect(page.getByRole('status').filter({ hasText: 'Not accepted — try again.' })).toBeVisible();
    const flow = await page.evaluate(() => JSON.parse(localStorage.getItem('daily-puzzle-hub.domino.flow.v2') ?? '{}')['2026-12-25']);
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('daily-puzzle-hub.domino.chain.v2') ?? '{}')['2026-12-25']);
    expect(flow).toMatchObject({ phase: 'running', deadlineAt: deadline, roundIndex: 0 });
    expect(saved.rounds[0]).toMatchObject({ scored: false, score: 0, draft: guess });
  }
  await page.clock.runFor(60_000);
  await expect.poll(async () => page.evaluate(() => JSON.parse(localStorage.getItem('daily-puzzle-hub.domino.flow.v2') ?? '{}')['2026-12-25']?.phase)).toBe('feedback');
  let saved = await page.evaluate(() => JSON.parse(localStorage.getItem('daily-puzzle-hub.domino.chain.v2') ?? '{}')['2026-12-25']);
  expect(saved.rounds[0]).toMatchObject({ scored: true, score: 0, base: 0, bonus: 0, draft: 'Rubbish', fallbackAnchor: expect.any(String) });
  expect(saved.rounds[0].answerId).toBeUndefined();
  await page.clock.runFor(1_000);
  saved = await page.evaluate(() => JSON.parse(localStorage.getItem('daily-puzzle-hub.domino.chain.v2') ?? '{}')['2026-12-25']);
  expect(saved.rounds[0].score).toBe(0);
  expect(saved.rounds.filter((round: { scored: boolean }) => round.scored)).toHaveLength(1);
  await expect(page.locator('.compact-result.chain-feedback')).toContainText('0 points');
});

test('Footnote rejects an unknown answer without advancing or resetting time, then accepts the Olympic-events paraphrase', async ({ page }) => {
  const date = '2026-12-27';
  const flowKey = 'daily-puzzle-hub.footnote.flow.v2';
  await prepare(page, `${date}T12:00:00Z`);
  await chooseGame(page, 'Footnote');
  const help = page.getByRole('dialog', { name: 'How to play Footnote' });
  if (await help.count()) await help.getByRole('button', { name: /got it/i }).click();
  await assertNoPageScroll(page);
  await startWithCountdown(page, /open the archive/i, flowKey, date);
  const initial = await page.evaluate(([key, day]) => JSON.parse(localStorage.getItem(key) ?? '{}')[day], [flowKey, date]);
  const deadline = initial.deadlineAt;
  const input = page.getByRole('textbox', { name: 'Your connection' });
  await input.fill('they have a stadium');
  await page.getByRole('button', { name: /submit connection/i }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Not accepted' })).toBeVisible();
  await expect(page.getByRole('timer')).toHaveAttribute('aria-label', '60 seconds remaining');
  const flow = await page.evaluate(([key, day]) => JSON.parse(localStorage.getItem(key) ?? '{}')[day], [flowKey, date]);
  let saved = await page.evaluate(([key, day]) => JSON.parse(localStorage.getItem(key) ?? '{}')[day], ['daily-puzzle-hub.footnote.daily.v2', date]);
  expect(flow).toMatchObject({ phase: 'running', deadlineAt: deadline, roundIndex: 0 });
  expect(saved.rounds[0]).toMatchObject({ attempted: false, score: 0, guess: 'they have a stadium' });
  await assertNoPageScroll(page);

  await input.fill('all three have men’s and women’s Olympic events');
  await page.getByRole('button', { name: /submit connection/i }).click();
  await expect.poll(async () => page.evaluate(([key, day]) => JSON.parse(localStorage.getItem(key) ?? '{}')[day]?.phase, [flowKey, date])).toBe('feedback');
  saved = await page.evaluate(([key, day]) => JSON.parse(localStorage.getItem(key) ?? '{}')[day], ['daily-puzzle-hub.footnote.daily.v2', date]);
  expect(saved.rounds[0]).toMatchObject({ attempted: true, score: 1.5, base: 1, bonus: 0.5, tier: 'rare', connectionIndex: expect.any(Number) });
  await assertNoPageScroll(page);
});

test('Domino rejects a wrong prefix without consuming the round, then accepts a valid city', async ({ page }) => {
  await prepare(page);
  await chooseGame(page, 'Domino');
  await page.getByRole('dialog', { name: 'How to play Domino' }).getByRole('button', { name: /got it/i }).click();
  await startWithCountdown(page, /start chain/i, 'daily-puzzle-hub.domino.flow.v2');
  const answer = page.getByRole('textbox', { name: 'Your city' });
  await answer.fill('Paris');
  await answer.press('Tab');
  await page.getByRole('button', { name: /lock answer/i }).press('Enter');
  await expect(page.getByRole('status').filter({ hasText: 'Not accepted — try again.' })).toBeVisible();
  await expect(answer).toHaveValue('Paris');
  let stored = await page.evaluate(() => JSON.parse(localStorage.getItem('daily-puzzle-hub.domino.chain.v2') ?? 'null'));
  expect(stored['2026-12-25'].rounds[0]).toMatchObject({ draft: 'Paris', scored: false, score: 0 });
  await answer.fill('Rome');
  await answer.press('Tab');
  await page.getByRole('button', { name: /lock answer/i }).press('Enter');
  await expect.poll(async () => page.evaluate(() => JSON.parse(localStorage.getItem('daily-puzzle-hub.domino.flow.v2') ?? '{}')['2026-12-25']?.phase)).toBe('feedback');
  await page.clock.runFor(400);
  stored = await page.evaluate(() => JSON.parse(localStorage.getItem('daily-puzzle-hub.domino.chain.v2') ?? 'null'));
  expect(stored['2026-12-25'].rounds[0]).toMatchObject({ draft: 'Rome', scored: true, score: 1, tier: 'common' });
  await expect(page.locator('.compact-result.chain-feedback')).toContainText(/1 points/i);
  await advanceThroughCountdown(page);
  await expect(page.getByRole('heading', { name: 'Name a country beginning with E' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('Domino retains an already saved Paris score and tier after city rarity metadata changes', async ({ page }) => {
  await prepare(page);
  await chooseGame(page, 'Domino');
  await page.getByRole('dialog', { name: 'How to play Domino' }).getByRole('button', { name: /got it/i }).click();
  const deadlineAt = await page.evaluate(() => Date.now() + 60_000);
  await page.evaluate((deadline) => {
    localStorage.setItem('daily-puzzle-hub.domino.chain.v2', JSON.stringify({
      '2026-12-25': { rounds: [
        { answerId: 'city-21', draft: 'Paris', fallbackAnchor: 'Paris', scored: true, score: 2, base: 1, bonus: 1, tier: 'deep-cut' },
        { draft: '', scored: false, score: 0, base: 0, bonus: 0 },
        { draft: '', scored: false, score: 0, base: 0, bonus: 0 },
      ] },
    }));
    localStorage.setItem('daily-puzzle-hub.domino.flow.v2', JSON.stringify({
      '2026-12-25': { phase: 'running', roundIndex: 1, deadlineAt: deadline },
    }));
  }, deadlineAt);
  await page.reload();
  await chooseGame(page, 'Domino');
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('daily-puzzle-hub.domino.chain.v2') ?? '{}')['2026-12-25']);
  expect(saved.rounds[0]).toMatchObject({ answerId: 'city-21', draft: 'Paris', score: 2, tier: 'deep-cut' });
  await expect(page.getByRole('heading', { name: /beginning with S/i })).toBeVisible();
});


test('Domino accepts a reachable chain, persists the current round and awards the completion tier only at finish', async ({ page }) => {
  test.setTimeout(180_000);
  await prepare(page);
  await chooseGame(page, 'Domino');
  await page.getByRole('dialog', { name: 'How to play Domino' }).getByRole('button', { name: /got it/i }).click();
  await startWithCountdown(page, /start chain/i, 'daily-puzzle-hub.domino.flow.v2');
  await page.getByRole('textbox', { name: 'Your city' }).fill('Rome');
  await page.getByRole('button', { name: /lock answer/i }).click();
  await waitForEarnedReveal(page, 'daily-puzzle-hub.domino.flow.v2', '2026-12-25', '.compact-result.chain-feedback');
  await advanceThroughCountdown(page);
  await expect(page.getByRole('heading', { name: 'Name a country beginning with E' })).toBeVisible();
  const country = page.getByRole('textbox', { name: 'Your country' });
  await country.fill('Ethiopia');
  await page.reload();
  await chooseGame(page, 'Domino');
  await expect(page.getByRole('textbox', { name: 'Your country' })).toHaveValue('Ethiopia', { timeout: 20_000 });
  await page.getByRole('button', { name: /lock answer/i }).click();
  await waitForEarnedReveal(page, 'daily-puzzle-hub.domino.flow.v2', '2026-12-25', '.compact-result.chain-feedback');
  await advanceThroughCountdown(page);
  await expect(page.getByRole('heading', { name: 'Name a country beginning with A' })).toBeVisible();
  await page.getByRole('textbox', { name: 'Your country' }).fill('Albania');
  await page.getByRole('button', { name: /lock answer/i }).click();
  await waitForEarnedReveal(page, 'daily-puzzle-hub.domino.flow.v2', '2026-12-25', '.compact-result.chain-feedback');
  await finishLastTransition(page, 'daily-puzzle-hub.domino.flow.v2', '2026-12-25');
  await expect(page.getByRole('region', { name: 'Daily chain score and discovery review' })).toBeVisible();
  await expect(page.locator('.result-review')).toContainText('Special');
  const dominoShare = await page.locator('.result-review-share').boundingBox();
  expect(dominoShare).not.toBeNull();
  expect(dominoShare!.y + dominoShare!.height).toBeLessThanOrEqual(await page.evaluate(() => innerHeight));
  await inspectCompletedResultPages(page, 'Domino');
});

test('Footnote shows one connection prompt at a time and gives no correctness signal before submit', async ({ page }) => {
  await prepare(page, '2026-12-26T12:00:00Z');
  await chooseGame(page, 'Footnote');
  await page.getByRole('dialog', { name: 'How to play Footnote' }).getByRole('button', { name: /got it/i }).click();
  await expect(page.getByRole('heading', { name: 'In one city' })).toHaveCount(0);
  await startWithCountdown(page, /open the archive/i, 'daily-puzzle-hub.footnote.flow.v2', '2026-12-26');
  await expect(page.getByRole('heading', { name: 'In one city' })).toBeVisible();
  const input = page.getByRole('textbox', { name: 'Your connection' });
  await input.fill('Pariss');
  await expect(page.locator('.feedback-banner, .chain-feedback')).toHaveCount(0);
  await expect(input).toHaveValue('Pariss');
  await page.getByRole('button', { name: /submit connection/i }).click();
  await waitForEarnedReveal(page, 'daily-puzzle-hub.footnote.flow.v2', '2026-12-26', '.compact-result.chain-feedback');
  await expect(page.locator('.compact-result.chain-feedback')).toContainText('points');
  await advanceThroughCountdown(page);
  await expect(page.getByRole('heading', { name: 'A hidden sense' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('Footnote rejected guesses keep the same round and deadline, then one valid phrasing locks once', async ({ page }) => {
  test.setTimeout(60_000);
  await prepare(page, '2026-12-26T12:00:00Z');
  await chooseGame(page, 'Footnote');
  await page.getByRole('dialog', { name: 'How to play Footnote' }).getByRole('button', { name: /got it/i }).click();
  await startWithCountdown(page, /open the archive/i, 'daily-puzzle-hub.footnote.flow.v2', '2026-12-26');
  const input = page.getByRole('textbox', { name: 'Your connection' });
  const before = await page.evaluate(() => JSON.parse(localStorage.getItem('daily-puzzle-hub.footnote.flow.v2') ?? '{}')['2026-12-26']);
  for (const wrong of ['not Paris', 'Atlantis']) {
    await input.fill(wrong);
    await input.press('Tab');
    await page.getByRole('button', { name: /submit connection/i }).press('Enter');
    await expect(page.getByRole('status').filter({ hasText: 'Not accepted — try again.' })).toBeVisible();
    await expect(input).toHaveValue(wrong);
    await expect(input).toBeFocused();
    const state = await page.evaluate(() => JSON.parse(localStorage.getItem('daily-puzzle-hub.footnote.flow.v2') ?? '{}')['2026-12-26']);
    expect(state.phase).toBe('running');
    expect(state.roundIndex).toBe(0);
    expect(state.deadlineAt).toBe(before.deadlineAt);
    const progress = await page.evaluate(() => JSON.parse(localStorage.getItem('daily-puzzle-hub.footnote.daily.v2') ?? '{}')['2026-12-26']);
    expect(progress.rounds[0].attempted).toBe(false);
    expect(progress.rounds[0].score).toBe(0);
  }
  await input.fill('Paris, France');
  await input.press('Tab');
  await page.getByRole('button', { name: /submit connection/i }).press('Enter');
  await waitForEarnedReveal(page, 'daily-puzzle-hub.footnote.flow.v2', '2026-12-26', '.compact-result.chain-feedback');
  const accepted = await page.evaluate(() => JSON.parse(localStorage.getItem('daily-puzzle-hub.footnote.daily.v2') ?? '{}')['2026-12-26']);
  expect(accepted.rounds[0].attempted).toBe(true);
  expect(accepted.rounds[0].score).toBeGreaterThan(0);
});

test('Footnote future rotation keeps natural phrasing private until submit and scores the verified connection', async ({ page }) => {
  await prepare(page, '2026-12-27T12:00:00Z');
  await chooseGame(page, 'Footnote');
  await page.getByRole('dialog', { name: 'How to play Footnote' }).getByRole('button', { name: /got it/i }).click();
  await expect(page.getByRole('heading', { name: 'Different games, shared field' })).toHaveCount(0);
  await startWithCountdown(page, /open the archive/i, 'daily-puzzle-hub.footnote.flow.v2', '2026-12-27');
  await expect(page.getByRole('heading', { name: 'Different games, shared field' })).toBeVisible();
  const input = page.getByRole('textbox', { name: 'Your connection' });
  await input.fill('all three are ball sports');
  await expect(input).toHaveValue('all three are ball sports');
  await expect(page.locator('.chain-feedback, .compact-result')).toHaveCount(0);
  await page.getByRole('button', { name: /submit connection/i }).click();
  await waitForEarnedReveal(page, 'daily-puzzle-hub.footnote.flow.v2', '2026-12-27', '.compact-result.chain-feedback');
  await expect(page.locator('.compact-result.chain-feedback')).toContainText('ball');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('iPhone 14 accepts an authored without-phrase in a future UTC Footnote round', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'iphone-14', 'The authored “without” answer is exercised on iPhone 14.');
  const date = '2027-01-01';
  const flowKey = 'daily-puzzle-hub.footnote.flow.v2';
  await prepare(page, `${date}T12:00:00Z`);
  await chooseGame(page, 'Footnote');
  await page.getByRole('dialog', { name: 'How to play Footnote' }).getByRole('button', { name: /got it/i }).click();
  await startWithCountdown(page, /open the archive/i, flowKey, date);

  for (const guess of ['they are all cephalopods', 'citrus fruits']) {
    await page.getByRole('textbox', { name: 'Your connection' }).fill(guess);
    await page.getByRole('button', { name: /submit connection/i }).click();
    await waitForEarnedReveal(page, flowKey, date, '.compact-result.chain-feedback');
    await advanceThroughCountdown(page);
  }

  const input = page.getByRole('textbox', { name: 'Your connection' });
  await input.fill('seen without a telescope');
  await page.getByRole('button', { name: /submit connection/i }).click();
  await waitForEarnedReveal(page, flowKey, date, '.compact-result.chain-feedback');
  await expect(page.locator('.compact-result.chain-feedback')).toContainText('points');
  const saved = await page.evaluate(([key, day]) => JSON.parse(localStorage.getItem(key) ?? '{}')[day], ['daily-puzzle-hub.footnote.daily.v2', date]);
  expect(saved.rounds[2].guess).toBe('seen without a telescope');
  expect(saved.rounds[2].score).toBeGreaterThan(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('iPhone 14 completes all three revised Jan 3 UTC Footnote prompts', async ({ page }, testInfo) => {
  test.setTimeout(60_000);
  test.skip(testInfo.project.name !== 'iphone-14', 'The new UTC content batch is exercised on iPhone 14.');
  const date = '2027-01-03';
  const flowKey = 'daily-puzzle-hub.footnote.flow.v2';
  await prepare(page, `${date}T12:00:00Z`);
  await chooseGame(page, 'Footnote');
  await page.getByRole('dialog', { name: 'How to play Footnote' }).getByRole('button', { name: /got it/i }).click();
  await expect(page.getByRole('heading', { name: 'A long way out' })).toHaveCount(0);
  await startWithCountdown(page, /open the archive/i, flowKey, date);
  await expect(page.getByRole('heading', { name: 'A long way out' })).toBeVisible();
  const input = page.getByRole('textbox', { name: 'Your connection' });
  await input.fill('flew past Jupiter');
  await expect(page.locator('.chain-feedback, .compact-result')).toHaveCount(0);
  await page.getByRole('button', { name: /submit connection/i }).click();
  await waitForEarnedReveal(page, flowKey, date, '.compact-result.chain-feedback');
  await expect(page.locator('.compact-result.chain-feedback')).toContainText('points');
  await advanceThroughCountdown(page);
  await page.getByRole('textbox', { name: 'Your connection' }).fill('won a Nobel Prize in Physics');
  await page.getByRole('button', { name: /submit connection/i }).click();
  await waitForEarnedReveal(page, flowKey, date, '.compact-result.chain-feedback');
  await advanceThroughCountdown(page);
  await page.getByRole('textbox', { name: 'Your connection' }).fill('PDO cheeses');
  await page.getByRole('button', { name: /submit connection/i }).click();
  await waitForEarnedReveal(page, flowKey, date, '.compact-result.chain-feedback');
  const saved = await page.evaluate(([key, day]) => JSON.parse(localStorage.getItem(key) ?? '{}')[day], ['daily-puzzle-hub.footnote.daily.v2', date]);
  expect(saved.rounds).toHaveLength(3);
  expect(saved.rounds.map((round: { guess: string; score: number }) => round.guess)).toEqual(['flew past Jupiter', 'won a Nobel Prize in Physics', 'PDO cheeses']);
  expect(saved.rounds.every((round: { score: number }) => round.score > 0)).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('Footnote scores three prompts once, preserves the active deadline and auto-locks the final timeout', async ({ page }) => {
  test.setTimeout(120_000);
  await prepare(page, '2026-12-26T12:00:00Z');
  await chooseGame(page, 'Footnote');
  await page.getByRole('dialog', { name: 'How to play Footnote' }).getByRole('button', { name: /got it/i }).click();
  await startWithCountdown(page, /open the archive/i, 'daily-puzzle-hub.footnote.flow.v2', '2026-12-26');
  const firstAnswer = page.getByRole('textbox', { name: 'Your connection' });
  await firstAnswer.fill('Paris');
  await firstAnswer.press('Tab');
  await page.getByRole('button', { name: /submit connection/i }).press('Enter');
  await waitForEarnedReveal(page, 'daily-puzzle-hub.footnote.flow.v2', '2026-12-26', '.compact-result.chain-feedback');
  await expect(page.locator('.compact-result.chain-feedback')).toContainText('Common');
  await advanceThroughCountdown(page);
  await expect(page.getByRole('heading', { name: 'A hidden sense' })).toBeVisible();
  await expect(page.getByRole('button', { name: /open the archive/i })).toHaveCount(0);
  const secondAnswer = page.getByRole('textbox', { name: 'Your connection' });
  await secondAnswer.fill('made up answer');
  const flowBefore = await page.evaluate(() => JSON.parse(localStorage.getItem('daily-puzzle-hub.footnote.flow.v2') ?? 'null'));
  await page.reload();
  await chooseGame(page, 'Footnote');
  await expect(page.getByRole('textbox', { name: 'Your connection' })).toHaveValue('made up answer');
  const flowAfter = await page.evaluate(() => JSON.parse(localStorage.getItem('daily-puzzle-hub.footnote.flow.v2') ?? 'null'));
  expect(flowAfter['2026-12-26'].deadlineAt).toBe(flowBefore['2026-12-26'].deadlineAt);
  await page.getByRole('button', { name: /submit connection/i }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Not accepted — try again.' })).toBeVisible();
  const afterRejected = await page.evaluate(() => JSON.parse(localStorage.getItem('daily-puzzle-hub.footnote.flow.v2') ?? 'null'));
  expect(afterRejected['2026-12-26'].phase).toBe('running');
  expect(afterRejected['2026-12-26'].deadlineAt).toBe(flowBefore['2026-12-26'].deadlineAt);
  await page.clock.pauseAt(new Date(flowBefore['2026-12-26'].deadlineAt));
  await waitForEarnedReveal(page, 'daily-puzzle-hub.footnote.flow.v2', '2026-12-26', '.compact-result.chain-feedback');
  await expect(page.locator('.compact-result.chain-feedback')).toContainText('0 points');
  await expect(page.locator('.archive-scene-window')).toHaveClass(/archive-missed/);
  await expect(page.locator('.archive-stamp')).toContainText('KEEP SEARCHING');
  await expect(page.locator('.archive-stamp')).not.toContainText('PTS');
  await advanceThroughCountdown(page);
  await expect(page.getByRole('heading', { name: 'A plant science surprise' })).toBeVisible();
  await page.clock.runFor(60_000);
  await page.clock.runFor(2100);
  await expect(page.getByRole('region', { name: 'Daily archive score and discovery review' })).toBeVisible();
  await expect(page.locator('.result-review')).toContainText('1 / 9 points');
  const footnoteShare = await page.locator('.result-review-share').boundingBox();
  expect(footnoteShare).not.toBeNull();
  expect(footnoteShare!.y + footnoteShare!.height).toBeLessThanOrEqual(await page.evaluate(() => innerHeight));
  await inspectCompletedResultPages(page, 'Footnote');
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('daily-puzzle-hub.footnote.daily.v2') ?? 'null'));
  expect(stored['2026-12-26'].rounds.map((round: { finished: boolean }) => round.finished)).toEqual([true, true, true]);
  expect(stored['2026-12-26'].rounds.map((round: { score: number }) => round.score)).toEqual([1, 0, 0]);
});

test('the game scene and prompt fit iPhone 14 width without horizontal overflow', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'iphone-14', 'Mobile layout is checked in the iPhone 14 project.');
  await prepare(page);
  await chooseGame(page, 'Domino');
  await page.getByRole('dialog', { name: 'How to play Domino' }).getByRole('button', { name: /got it/i }).click();
  await startWithCountdown(page, /start chain/i, 'daily-puzzle-hub.domino.flow.v2');
  const card = await page.locator('.question-card').boundingBox();
  expect(card).not.toBeNull();
  expect(card!.x).toBeGreaterThanOrEqual(0);
  expect(card!.x + card!.width).toBeLessThanOrEqual(390);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('pixel scenes visibly move behind readable prompts and Domino tiles topple in sequence', async ({ page }, testInfo) => {
  test.setTimeout(90_000);
  await page.clock.install({ time: new Date('2026-12-25T12:00:00Z') });
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.getByRole('dialog', { name: 'How to play Collector' }).getByRole('button', { name: /got it/i }).click();
  await startWithCountdown(page, /start collecting/i, 'daily-puzzle-hub.collector.flow.v1');
  await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now() + 100)));
  const cloudTransform = () => page.locator('.sky-cloud').first().evaluate((element) => getComputedStyle(element).transform);
  const altitude = () => page.locator('.collector-scene-window .sky-pilot').evaluate((element) => getComputedStyle(element).top);
  const cloudBefore = await cloudTransform();
  const altitudeBefore = await altitude();
  await page.screenshot({ path: `test-results/${testInfo.project.name}-collector-before.png` });
  await page.clock.runFor(1200);
  const cloudAfter = await cloudTransform();
  expect(cloudAfter).not.toBe(cloudBefore);
  for (const [index, answer] of ['France','Germany','Austria'].entries()) await page.getByRole('textbox').nth(index).fill(answer);
  await page.getByRole('button', { name: /submit and score/i }).click();
  await waitForEarnedReveal(page, 'daily-puzzle-hub.collector.flow.v1', '2026-12-25', '.compact-result');
  await page.clock.runFor(600);
  const altitudeAfter = await altitude();
  expect(Number.parseFloat(altitudeAfter)).toBeLessThan(Number.parseFloat(altitudeBefore));
  await page.screenshot({ path: `test-results/${testInfo.project.name}-collector-after.png` });

  await chooseGame(page, 'Domino');
  await page.getByRole('dialog', { name: 'How to play Domino' }).getByRole('button', { name: /got it/i }).click();
  await startWithCountdown(page, /start chain/i, 'daily-puzzle-hub.domino.flow.v2');
  await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now() + 100)));
  await page.screenshot({ path: `test-results/${testInfo.project.name}-domino-active.png` });
  await page.getByRole('textbox', { name: 'Your city' }).fill('Rome');
  await page.getByRole('button', { name: /lock answer/i }).click();
  await waitForEarnedReveal(page, 'daily-puzzle-hub.domino.flow.v2', '2026-12-25', '.compact-result.chain-feedback');
  const firstTile = page.locator('.domino-scene-window i').nth(0);
  const lastTile = page.locator('.domino-scene-window i').nth(4);
  const firstTileBefore = await firstTile.evaluate((element) => getComputedStyle(element).transform);
  const lastTileBefore = await lastTile.evaluate((element) => getComputedStyle(element).transform);
  const firstTileDelay = await firstTile.evaluate((element) => Number.parseFloat(getComputedStyle(element).animationDelay));
  const lastTileDelay = await lastTile.evaluate((element) => Number.parseFloat(getComputedStyle(element).animationDelay));
  expect(lastTileDelay).toBeGreaterThan(firstTileDelay);
  await page.screenshot({ path: `test-results/${testInfo.project.name}-domino-before.png` });
  await page.clock.runFor(300);
  const firstTileAfter = await firstTile.evaluate((element) => getComputedStyle(element).transform);
  expect(firstTileAfter).not.toBe(firstTileBefore);
  await page.clock.runFor(650);
  const lastTileAfter = await lastTile.evaluate((element) => getComputedStyle(element).transform);
  expect(lastTileAfter).not.toBe(lastTileBefore);
  await page.screenshot({ path: `test-results/${testInfo.project.name}-domino-after.png` });

  await chooseGame(page, 'Footnote');
  await page.getByRole('dialog', { name: 'How to play Footnote' }).getByRole('button', { name: /got it/i }).click();
  await startWithCountdown(page, /open the archive/i, 'daily-puzzle-hub.footnote.flow.v2', '2026-12-25');
  await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now() + 100)));
  await expect(page.locator('.archive-folio')).toHaveCount(3);
  await expect(page.locator('.archive-folio i')).toHaveCount(9);
  await expect(page.locator('.archive-thread path')).toHaveCSS('stroke', 'rgba(102, 109, 157, 0.4)');
  await page.screenshot({ path: `test-results/${testInfo.project.name}-footnote-before.png` });
  await page.getByRole('textbox', { name: 'Your connection' }).fill('retrograde rotation');
  await page.getByRole('button', { name: /submit connection/i }).click();
  await waitForEarnedReveal(page, 'daily-puzzle-hub.footnote.flow.v2', '2026-12-25', '.compact-result.chain-feedback');
  await expect(page.locator('.compact-result.chain-feedback')).toContainText('Special');
  await expect(page.locator('.archive-scene-window')).toHaveClass(/archive-linked/);
  await expect(page.locator('.archive-stamp')).toContainText('Special');
  await expect(page.locator('.archive-stamp')).toContainText('3 PTS');
  await expect(page.locator('.archive-thread path')).toHaveCSS('stroke', 'rgb(243, 203, 100)');
  await page.screenshot({ path: `test-results/${testInfo.project.name}-footnote-linked-reveal.png` });
  const footnoteFlow = await page.evaluate(() => JSON.parse(localStorage.getItem('daily-puzzle-hub.footnote.flow.v2') ?? '{}')['2026-12-25']);
  await page.clock.pauseAt(new Date(footnoteFlow.transitionUntil + 1));
  await expect(page.locator('.launch-countdown')).toBeVisible();
  await expect(page.locator('.archive-folio-1')).toHaveCSS('animation-name', 'archive-page-turn');
});

for (const game of [
  { name: 'Collector', start: /start collecting/i, key: 'daily-puzzle-hub.collector.flow.v1' },
  { name: 'Domino', start: /start chain/i, key: 'daily-puzzle-hub.domino.flow.v2' },
  { name: 'Footnote', start: /open the archive/i, key: 'daily-puzzle-hub.footnote.flow.v2' },
] as const) {
  test(`${game.name} keeps answer controls above a simulated native keyboard`, async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'iphone-14-webkit', 'Native visual viewport regression uses mobile WebKit.');
    await prepare(page);
    if (game.name !== 'Collector') {
      await chooseGame(page, game.name);
      await page.getByRole('dialog', { name: `How to play ${game.name}` }).getByRole('button', { name: /got it/i }).click();
    }
    await startWithCountdown(page, game.start, game.key);
    await page.locator('.question-card input').first().focus();
    const changeVisualViewport = async (height: number, offsetTop: number) => page.evaluate(({ height, offsetTop }) => {
      const vv = window.visualViewport!;
      Object.defineProperty(vv, 'height', { configurable: true, value: height });
      Object.defineProperty(vv, 'offsetTop', { configurable: true, value: offsetTop });
      vv.dispatchEvent(new Event('resize'));
      vv.dispatchEvent(new Event('scroll'));
    }, { height, offsetTop });
    for (const offset of [0, 45]) {
      await changeVisualViewport(350, offset);
      await expect(page.locator('.app-shell')).toHaveClass(/keyboard-compact/);
      const geometry = await page.locator('.question-card').evaluate(card => {
        const r = card.getBoundingClientRect();
        return { rect: r.toJSON(), controls: [...card.querySelectorAll('input, .submit-button, [role=timer]')].map(el => el.getBoundingClientRect().toJSON()) };
      });
      expect(geometry.controls.length).toBeGreaterThanOrEqual(3);
      for (const control of geometry.controls) {
        expect(control.top).toBeGreaterThanOrEqual(offset);
        expect(control.bottom).toBeLessThanOrEqual(Math.min(geometry.rect.bottom, offset + 350));
      }
      await assertNoPageScroll(page);
    }
    await page.locator('.question-card input').first().fill('not-a-real-answer-xyz');
    await page.locator('.question-card .submit-button').click();
    await expect(page.locator('.question-card input').first()).toBeVisible();
    await expect(page.getByRole('timer')).toBeVisible();
    await expect(page.locator('.app-shell')).toHaveClass(/keyboard-compact/);
    await changeVisualViewport(844, 0);
    await expect(page.locator('.app-shell')).not.toHaveClass(/keyboard-compact/);
    await expect(page.locator('.topbar')).toBeVisible();
    await expect(page.locator('.scene-window')).toBeVisible();
  });
}

test('Footnote accepts ordinary one-word connections in all three daily rounds', async ({ page }) => {
  test.setTimeout(60_000);
  const date = '2026-12-27';
  const flowKey = 'daily-puzzle-hub.footnote.flow.v2';
  await prepare(page, `${date}T12:00:00Z`);
  await chooseGame(page, 'Footnote');
  await page.getByRole('dialog', { name: 'How to play Footnote' }).getByRole('button', { name: /got it/i }).click();
  await startWithCountdown(page, /open the archive/i, flowKey, date);
  const input = page.getByRole('textbox', { name: 'Your connection' });
  for (const guess of ['sports', 'famous landmarks', 'plants']) {
    const wrong = guess === 'sports' ? 'ports' : guess === 'plants' ? 'pants' : null;
    if (wrong) {
      const before = await page.evaluate(([key, day]) => JSON.parse(localStorage.getItem(key) ?? '{}')[day], [flowKey, date]);
      await input.fill(wrong);
      await input.press('Tab');
      await page.getByRole('button', { name: /submit connection/i }).press('Enter');
      await expect(page.locator('#footnote-attempt-status')).toContainText(/Not accepted.*try again/);
      const after = await page.evaluate(([key, day]) => JSON.parse(localStorage.getItem(key) ?? '{}')[day], [flowKey, date]);
      expect(after.roundIndex).toBe(before.roundIndex);
      expect(after.deadlineAt).toBe(before.deadlineAt);
    }
    await input.fill(guess);
    await page.getByRole('button', { name: /submit connection/i }).click();
    await waitForEarnedReveal(page, flowKey, date, '.compact-result.chain-feedback');
    await expect(page.locator('.compact-result.chain-feedback')).toContainText('points');
    if (guess !== 'plants') await advanceThroughCountdown(page);
  }
  const saved = await page.evaluate(([key, day]) => JSON.parse(localStorage.getItem(key) ?? '{}')[day], ['daily-puzzle-hub.footnote.daily.v2', date]);
  expect(saved.rounds.map((round: { guess: string; score: number }) => round.guess)).toEqual(['sports', 'famous landmarks', 'plants']);
  expect(saved.rounds.every((round: { score: number }) => round.score > 0)).toBe(true);
});
