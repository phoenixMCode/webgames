import { expect, test, type Page } from '@playwright/test';

type Game = 'Collector' | 'Domino' | 'Footnote';
const settings: Record<Game, { start: RegExp; flow: string; input: string }> = {
  Collector: { start: /start collecting/i, flow: 'daily-puzzle-hub.collector.flow.v1', input: 'answer-' },
  Domino: { start: /start chain/i, flow: 'daily-puzzle-hub.domino.flow.v2', input: 'chain-answer' },
  Footnote: { start: /open the archive/i, flow: 'daily-puzzle-hub.footnote.flow.v2', input: 'connection-answer' },
};

async function prepare(page: Page, game: Game, width: number) {
  await page.clock.install({ time: new Date('2026-12-25T12:00:00Z') });
  await page.setViewportSize({ width, height: 844 });
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  const initialHelp = page.getByRole('dialog');
  if (await initialHelp.count()) await initialHelp.getByRole('button', { name: /got it/i }).click();
  if (game !== 'Collector') {
    await page.getByRole('button', { name: 'Choose game' }).click();
    await page.getByRole('menuitemradio', { name: new RegExp(game) }).click();
  }
  const help = page.getByRole('dialog', { name: `How to play ${game}` });
  if (await help.count()) await help.getByRole('button', { name: /got it/i }).click();
}

async function geometry(page: Page) {
  return page.evaluate(() => {
    const box = (selector: string) => {
      const element = document.querySelector<HTMLElement>(selector);
      if (!element) return null;
      const rect = element.getBoundingClientRect();
      return { top: Math.round(rect.top), bottom: Math.round(rect.bottom), height: Math.round(rect.height) };
    };
    const vv = window.visualViewport;
    return {
      scrollY: window.scrollY,
      viewport: { width: vv?.width ?? innerWidth, height: vv?.height ?? innerHeight },
      header: box('.topbar'),
      card: box('.question-card'),
      cardScroll: (() => { const card = document.querySelector<HTMLElement>('.question-card'); return card ? { top: card.scrollTop, height: card.clientHeight, content: card.scrollHeight } : null; })(),
      prompt: box('.question-card h2'),
      progress: box('.round-progress, .domino-progress'),
      input: box('.question-card input'),
      submit: box('.question-card .submit-button'),
      shellPosition: getComputedStyle(document.querySelector('.app-shell')!).position,
      documentOverflow: getComputedStyle(document.documentElement).overflow,
      documentHeight: document.documentElement.scrollHeight,
      bodyHeight: document.body.scrollHeight,
      inputFontSize: document.querySelector('.question-card input') ? getComputedStyle(document.querySelector('.question-card input')!).fontSize : null,
      formPosition: document.querySelector('.guess-form, .chain-answer-row, .footnote-form') ? getComputedStyle(document.querySelector('.guess-form, .chain-answer-row, .footnote-form')!).position : null,
    };
  });
}

async function assertNoPageScroll(page: Page) {
  const measured = await page.evaluate(() => {
    window.scrollTo(0, 300);
    document.dispatchEvent(new WheelEvent('wheel', { deltaY: 240, bubbles: true }));
    return { y: window.scrollY, root: document.documentElement.scrollHeight, body: document.body.scrollHeight, viewport: innerHeight };
  });
  expect(measured.y).toBe(0);
  expect(measured.root).toBeLessThanOrEqual(measured.viewport);
  expect(measured.body).toBeLessThanOrEqual(measured.viewport);
}

for (const game of ['Collector', 'Domino', 'Footnote'] as const) {
  test(`${game} keeps a fixed challenge canvas through typing, score reveal, and automatic next round`, async ({ page }, testInfo) => {
    test.setTimeout(60_000);
    const config = settings[game];
    const date = '2026-12-25';
    const width = testInfo.project.name === 'desktop-chromium' ? 1280 : 390;
    await prepare(page, game, width);
    await assertNoPageScroll(page);
    await expect(page.locator('.app-shell')).not.toHaveClass(/challenge-active/);
    await expect(page.locator('html')).toHaveCSS('overflow', 'hidden');
    await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now() + 10_000)));
    await page.getByRole('button', { name: config.start }).click();
    const beforeFlow = await page.evaluate(([key, day]) => JSON.parse(localStorage.getItem(key) ?? '{}')[day], [config.flow, date]);
    await page.clock.pauseAt(new Date(beforeFlow.countdownUntil));
    await expect(page.getByRole('timer')).toHaveAttribute('aria-label', '60 seconds remaining');
    await expect(page.locator('.app-shell')).toHaveClass(/challenge-active/);
    await expect(page.locator('html')).toHaveCSS('overflow', 'hidden');

    const first = await geometry(page);
    expect(first.shellPosition).toBe('fixed');
    expect(first.inputFontSize).toBe('16px');
    expect(first.scrollY).toBe(0);
    expect(first.cardScroll!.content).toBeLessThanOrEqual(first.cardScroll!.height + 2);
    expect(first.header?.top).toBeGreaterThanOrEqual(0);
    expect(first.header!.bottom).toBeLessThanOrEqual(first.viewport.height);
    expect(first.input!.bottom).toBeLessThanOrEqual(first.viewport.height);
    expect(first.submit!.bottom).toBeLessThanOrEqual(first.viewport.height);

    const input = game === 'Collector' ? page.getByRole('textbox').first() : page.locator(`#${config.input}`);
    await input.click();
    const focused = await geometry(page);
    expect(focused.scrollY).toBe(first.scrollY);
    expect(focused.header?.top).toBe(first.header?.top);
    expect(focused.prompt?.top).toBe(first.prompt?.top);
    expect(focused.input?.top).toBe(first.input?.top);
    expect(Math.abs(focused.submit!.top - first.submit!.top)).toBeLessThanOrEqual(2);
    await input.fill(game === 'Collector' ? 'France' : game === 'Domino' ? 'Rome' : 'retrograde rotation');
    const typed = await geometry(page);
    expect(typed.scrollY).toBe(first.scrollY);
    expect(typed.header?.top).toBe(first.header?.top);
    expect(typed.prompt?.top).toBe(first.prompt?.top);
    expect(typed.input?.top).toBe(first.input?.top);
    expect(Math.abs(typed.submit!.top - first.submit!.top)).toBeLessThanOrEqual(2);
    expect(typed.input!.bottom).toBeLessThanOrEqual(typed.viewport.height);
    expect(typed.submit!.bottom).toBeLessThanOrEqual(typed.viewport.height);

    // A 520px layout viewport approximates the visible area after a mobile keyboard opens.
    // Playwright cannot reproduce iOS keyboard animation or its exact visualViewport offsets.
    await page.setViewportSize({ width, height: 520 });
    await page.evaluate(() => window.visualViewport?.dispatchEvent(new Event('resize')));
    await expect(input).toBeVisible();
    const keyboard = await geometry(page);
    expect(['relative', 'absolute']).toContain(keyboard.formPosition);
    expect(keyboard.scrollY).toBe(0);
    expect(keyboard.header!.top).toBeGreaterThanOrEqual(0);
    expect(keyboard.input!.top).toBeGreaterThanOrEqual(keyboard.header!.bottom);
    expect(keyboard.input!.bottom).toBeLessThanOrEqual(keyboard.viewport.height);
    expect(keyboard.submit!.bottom).toBeLessThanOrEqual(keyboard.viewport.height);
    if (await page.locator('.suggestion-list:visible').count()) {
      const suggestionBounds = await page.locator('.suggestion-list:visible').first().boundingBox();
      expect(suggestionBounds).not.toBeNull();
      expect(suggestionBounds!.bottom).toBeLessThanOrEqual(keyboard.viewport.height);
    } else expect(keyboard.cardScroll!.content).toBeLessThanOrEqual(keyboard.cardScroll!.height + 2);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await assertNoPageScroll(page);

    await page.setViewportSize({ width, height: 844 });
    if (game === 'Collector') {
      await input.press('Tab');
      await expect(input).toHaveValue('France');
      expect(await page.locator('.suggestion-list').count()).toBe(0);
    }
    if (game === 'Collector') {
      await page.getByRole('textbox').nth(1).fill('Germany');
      await page.getByRole('textbox').nth(2).fill('Austria');
    }
    await page.locator('.question-card .submit-button').click();
    await expect.poll(async () => page.evaluate(([key, day]) => JSON.parse(localStorage.getItem(key) ?? '{}')[day]?.phase, [config.flow, date])).toBe('feedback');
    const stored = await page.evaluate(([key, day]) => JSON.parse(localStorage.getItem(key) ?? '{}')[day], [config.flow, date]);
    expect(stored.phase).toBe('feedback');
    const revealAt = stored.revealAt;
    const transitionUntil = stored.transitionUntil;
    await page.clock.pauseAt(new Date(revealAt));
    await expect(page.locator('.compact-result')).toBeVisible();
    const resultGeometry = await geometry(page);
    await assertNoPageScroll(page);
    expect(resultGeometry.cardScroll!.content).toBeLessThanOrEqual(resultGeometry.cardScroll!.height + 2);
    expect(resultGeometry.scrollY).toBe(0);
    expect(resultGeometry.header?.top).toBe(first.header?.top);
    await page.clock.pauseAt(new Date(transitionUntil + 1));
    const nextCountdown = await page.evaluate(([key, day]) => JSON.parse(localStorage.getItem(key) ?? '{}')[day], [config.flow, date]);
    expect(nextCountdown.phase).toBe('countdown');
    await page.clock.pauseAt(new Date(nextCountdown.countdownUntil));
    await expect(page.getByRole('timer')).toHaveAttribute('aria-label', '60 seconds remaining');
    const next = await geometry(page);
    await assertNoPageScroll(page);
    expect(next.cardScroll!.content).toBeLessThanOrEqual(next.cardScroll!.height + 2);
    expect(next.scrollY).toBe(0);
    expect(next.header?.top).toBe(first.header?.top);
    expect(next.input?.top).toBe(first.input?.top);
    expect(Math.abs(next.submit!.top - first.submit!.top)).toBeLessThanOrEqual(2);
    expect(next.input!.bottom).toBeLessThanOrEqual(next.viewport.height);
    expect(next.submit!.bottom).toBeLessThanOrEqual(next.viewport.height);
    expect(await page.evaluate(() => document.activeElement?.tagName)).not.toBe('INPUT');

    testInfo.annotations.push({ type: 'geometry', description: JSON.stringify({ first, typed, keyboard, result: resultGeometry, next }) });
  });

  test(`${game} has no scrolling on landing, help, picker, settings, and timed rounds`, async ({ page }, testInfo) => {
    test.setTimeout(60_000);
    const config = settings[game];
    const desktop = testInfo.project.name === 'desktop-chromium';
    await page.clock.install({ time: new Date('2026-12-25T12:00:00Z') });
    await page.setViewportSize(desktop ? { width: 1280, height: 720 } : { width: 390, height: 844 });
    await page.goto('/');
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    const onboarding = page.getByRole('dialog');
    if (await onboarding.count()) await onboarding.getByRole('button', { name: /got it/i }).click();
    if (game !== 'Collector') {
      await page.getByRole('button', { name: 'Choose game' }).click();
      await page.getByRole('menuitemradio', { name: new RegExp(game) }).click();
    }
    const gameHelp = page.getByRole('dialog', { name: `How to play ${game}` });
    if (await gameHelp.count()) await gameHelp.getByRole('button', { name: /got it/i }).click();
    await assertNoPageScroll(page);
    await page.getByRole('button', { name: 'Choose game' }).click();
    await assertNoPageScroll(page);
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Settings' }).click();
    await expect(page.getByRole('dialog', { name: 'Settings' })).toBeVisible();
    await assertNoPageScroll(page);
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'How to play' }).click();
    await assertNoPageScroll(page);
    await page.getByRole('button', { name: /next/i }).click();
    await assertNoPageScroll(page);
    await page.keyboard.press('Escape');
    await page.screenshot({ path: testInfo.outputPath(`${game}-${testInfo.project.name}-landing.png`) });

    await page.setViewportSize({ width: 390, height: 520 });
    await assertNoPageScroll(page);
    await page.getByRole('button', { name: config.start }).click();
    await assertNoPageScroll(page);
    await page.clock.runFor(3_100);
    await expect(page.locator('main')).toHaveAttribute('data-phase', 'running');
    await assertNoPageScroll(page);
    await page.screenshot({ path: testInfo.outputPath(`${game}-${testInfo.project.name}-active-short.png`) });
  });
}
