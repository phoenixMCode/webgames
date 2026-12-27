import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-25T12:00:00Z') });
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
});

async function chooseGame(page: import('@playwright/test').Page, game: 'Collector' | 'Domino' | 'Footnote') {
  await page.getByRole('button', { name: 'Choose game' }).click();
  await page.getByRole('menuitemradio', { name: new RegExp(game) }).click();
}

async function startWithCountdown(page: import('@playwright/test').Page, name: RegExp, key: string, date: string) {
  await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now() + 10_000)));
  await page.getByRole('button', { name }).click();
  const flow = await page.evaluate(([storageKey, day]) => JSON.parse(localStorage.getItem(storageKey) ?? '{}')[day], [key, date]);
  await expect(page.locator('.question-card h2')).toHaveCount(0);
  await page.clock.pauseAt(new Date(flow.countdownUntil));
  await expect(page.getByRole('timer')).toHaveAttribute('aria-label', '60 seconds remaining');
}

test('first-visit instructions are separate per game, dismissible, and reopen from help', async ({ page }, testInfo) => {
  const collectorHelp = page.getByRole('dialog', { name: 'How to play Collector' });
  await expect(collectorHelp).toBeVisible();
  await expect(collectorHelp).toContainText('Start once');
  expect(await collectorHelp.locator('button[aria-label="Close how to play"]').evaluate((element) => element === document.activeElement)).toBe(true);
  await page.keyboard.press('Escape');
  await expect(collectorHelp).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem('daily-puzzle-hub.help.collector.v1'))).toBe('seen');
  await chooseGame(page, 'Domino');
  const dominoHelp = page.getByRole('dialog', { name: 'How to play Domino' });
  await expect(dominoHelp).toBeVisible();
  await dominoHelp.getByRole('button', { name: /next/i }).click();
  await expect(dominoHelp).toContainText('last letter');
  await dominoHelp.getByRole('button', { name: /got it/i }).click();
  await chooseGame(page, 'Footnote');
  const footnoteHelp = page.getByRole('dialog', { name: 'How to play Footnote' });
  await expect(footnoteHelp).toBeVisible();
  if (testInfo.project.name === 'iphone-14') expect(await footnoteHelp.boundingBox()).not.toBeNull();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'How to play' }).click();
  await expect(footnoteHelp).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'How to play' })).toBeFocused();
  if (testInfo.project.name === 'iphone-14') expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('game color systems switch, sound stays muted across reload, and the scene remains behind the prompt', async ({ page }, testInfo) => {
  await page.getByRole('dialog', { name: 'How to play Collector' }).getByRole('button', { name: /got it/i }).click();
  const accent = async () => page.locator('.app-shell').evaluate((shell) => getComputedStyle(shell).getPropertyValue('--theme-accent').trim());
  const sceneBehindPrompt = async (selector: string) => page.evaluate((sceneSelector) => {
    const scene = document.querySelector(sceneSelector);
    const card = document.querySelector('.question-card');
    if (!scene || !card) return false;
    return Number(getComputedStyle(scene).zIndex) >= 0 && getComputedStyle(scene).pointerEvents === 'none' && getComputedStyle(card).backgroundColor === 'rgba(0, 0, 0, 0)';
  }, selector);
  const accents = [await accent()];
  expect(await sceneBehindPrompt('.collector-sky')).toBe(true);
  await page.getByRole('button', { name: 'Turn sound off' }).click();
  await expect(page.getByRole('button', { name: 'Turn sound on' })).toHaveAttribute('aria-pressed', 'false');
  expect(await page.evaluate(() => localStorage.getItem('daily-puzzle-hub.sound.v1'))).toBe('off');
  await chooseGame(page, 'Domino');
  await page.getByRole('dialog', { name: 'How to play Domino' }).getByRole('button', { name: /got it/i }).click();
  await expect(page.locator('.domino-landscape')).toBeVisible({ timeout: 20_000 });
  accents.push(await accent());
  expect(await sceneBehindPrompt('.domino-landscape')).toBe(true);
  await chooseGame(page, 'Footnote');
  await page.getByRole('dialog', { name: 'How to play Footnote' }).getByRole('button', { name: /got it/i }).click();
  accents.push(await accent());
  expect(await sceneBehindPrompt('.archive-atmosphere')).toBe(true);
  expect(new Set(accents).size).toBe(3);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Turn sound on' })).toHaveAttribute('aria-pressed', 'false');
  if (testInfo.project.name === 'iphone-14') expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('fresh screens disclose no daily prompt until Start; switcher stays generic and keyboard dismissible', async ({ page }, testInfo) => {
  await page.getByRole('dialog', { name: 'How to play Collector' }).getByRole('button', { name: /got it/i }).click();
  const bodyText = () => page.locator('body').innerText();
  await expect(page.getByRole('heading', { name: 'Worlds in one system' })).toHaveCount(0);
  await expect(page.getByText('FIVE SCORING TRAITS')).toHaveCount(0);
  await expect(page.getByRole('textbox')).toHaveCount(0);
  expect(await bodyText()).not.toContain('Europe');
  expect(await bodyText()).not.toContain('France');

  const trigger = page.getByRole('button', { name: 'Choose game' });
  await trigger.click();
  const menu = page.getByRole('menu', { name: 'Choose a daily game' });
  await expect(menu.getByRole('menuitemradio')).toHaveCount(3);
  await expect(menu).toContainText('Collector');
  await expect(menu).toContainText('Domino');
  await expect(menu).toContainText('Footnote');
  expect(await menu.innerText()).not.toMatch(/Eiffel|planet|country|clue|hint|Paris|Venus/i);
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
  await expect(trigger).toBeFocused();

  await chooseGame(page, 'Domino');
  const dominoHelp = page.getByRole('dialog', { name: 'How to play Domino' });
  if (await dominoHelp.count()) await dominoHelp.getByRole('button', { name: /got it/i }).click();
  await expect(page.getByRole('button', { name: /start chain/i })).toBeVisible();
  await expect(page.locator('.domino-progress')).toHaveCount(0);
  await expect(page.locator('.required-letter')).toHaveCount(0);
  await expect(page.getByText('Name a city beginning with R')).toHaveCount(0);
  expect(await bodyText()).not.toContain('Eiffel Tower');
  expect(await bodyText()).not.toContain('Rome');
  await trigger.click();
  await page.mouse.click(6, 300);
  await expect(menu).toHaveCount(0);

  await chooseGame(page, 'Footnote');
  const footnoteHelp = page.getByRole('dialog', { name: 'How to play Footnote' });
  if (await footnoteHelp.count()) await footnoteHelp.getByRole('button', { name: /got it/i }).click();
  await expect(page.getByRole('button', { name: /open the archive/i })).toBeVisible();
  await expect(page.locator('.domino-progress')).toHaveCount(0);
  await expect(page.locator('.footnote-clue')).toHaveCount(0);
  await expect(page.locator('.hint-card, .hint-action')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'A direction in common' })).toHaveCount(0);
  expect(await bodyText()).not.toContain('Venus');
  expect(await bodyText()).not.toContain('retrograde rotation');
  if (testInfo.project.name === 'iphone-14') {
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    expect(await trigger.boundingBox()).not.toBeNull();
  }
});

test('starting reveals only the current prompt and switching away preserves the running round', async ({ page }) => {
  await page.getByRole('dialog', { name: 'How to play Collector' }).getByRole('button', { name: /got it/i }).click();
  await startWithCountdown(page, /start collecting/i, 'daily-puzzle-hub.collector.flow.v1', '2026-12-25');
  await expect(page.getByRole('heading', { name: 'A European route' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Worlds in one system' })).toHaveCount(0);
  const deadline = await page.evaluate(() => JSON.parse(localStorage.getItem('daily-puzzle-hub.collector.flow.v1') ?? '{}')['2026-12-25'].deadlineAt);
  await chooseGame(page, 'Domino');
  const help = page.getByRole('dialog', { name: 'How to play Domino' });
  if (await help.count()) await help.getByRole('button', { name: /got it/i }).click();
  await chooseGame(page, 'Collector');
  const collectorHelp = page.getByRole('dialog', { name: 'How to play Collector' });
  if (await collectorHelp.count()) await collectorHelp.getByRole('button', { name: /got it/i }).click();
  await expect(page.getByRole('heading', { name: 'A European route' })).toBeVisible();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('daily-puzzle-hub.collector.flow.v1') ?? '{}')['2026-12-25'].deadlineAt)).toBe(deadline);
});

test('reduced-motion users still receive the earned score without decorative result motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.getByRole('dialog', { name: 'How to play Collector' }).getByRole('button', { name: /got it/i }).click();
  await page.getByRole('button', { name: /start collecting/i }).click();
  for (const [index, answer] of ['France','Germany','Austria'].entries()) await page.getByRole('textbox').nth(index).fill(answer);
  await page.getByRole('button', { name: /submit and score/i }).click();
  await page.clock.runFor(400);
  await expect(page.locator('.compact-result')).toBeVisible();
  expect(await page.locator('.compact-result .result-scene span').first().evaluate((element) => getComputedStyle(element).animationName)).toBe('none');
  await page.clock.runFor(600);
  await expect(page.locator('.daily-stats b').first()).not.toHaveText('0');
});
