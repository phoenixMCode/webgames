import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-25T12:00:00Z') });
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.getByRole('dialog', { name: 'How to play Collector' }).getByRole('button', { name: /got it/i }).click();
  await page.evaluate(() => {
    for (const game of ['domino', 'footnote']) localStorage.setItem(`daily-puzzle-hub.help.${game}.v1`, 'seen');
  });
});

test('first-visit instructions are per game, dismissible, and reopen from help', async ({ page }, testInfo) => {
  await page.evaluate(() => {
    for (const game of ['collector', 'domino', 'footnote']) localStorage.removeItem(`daily-puzzle-hub.help.${game}.v1`);
  });
  await page.reload();
  const collectorHelp = page.getByRole('dialog', { name: 'How to play Collector' });
  await expect(collectorHelp).toBeVisible();
  await expect(collectorHelp).toContainText('Submit once');
  expect(await collectorHelp.locator('button[aria-label="Close how to play"]').evaluate((element) => element === document.activeElement)).toBe(true);
  await page.keyboard.press('Escape');
  await expect(collectorHelp).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem('daily-puzzle-hub.help.collector.v1'))).toBe('seen');

  await page.getByRole('button', { name: /Domino/ }).click();
  await expect(page.getByRole('button', { name: /play the daily chainfall/i })).toBeVisible();
  const dominoHelp = page.getByRole('dialog', { name: 'How to play Domino' });
  await expect(dominoHelp).toBeVisible();
  await expect(dominoHelp).toContainText('wildcard');
  await dominoHelp.getByRole('button', { name: /got it/i }).click();
  expect(await page.evaluate(() => localStorage.getItem('daily-puzzle-hub.help.domino.v1'))).toBe('seen');

  await page.getByRole('button', { name: /Footnote/ }).click();
  await expect(page.getByRole('button', { name: /play the daily fact flight/i })).toBeVisible();
  const footnoteHelp = page.getByRole('dialog', { name: 'How to play Footnote' });
  await expect(footnoteHelp).toBeVisible();
  if (testInfo.project.name === 'iphone-14') expect(await footnoteHelp.boundingBox()).not.toBeNull();
  await page.keyboard.press('Escape');
  await expect(footnoteHelp).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem('daily-puzzle-hub.help.footnote.v1'))).toBe('seen');

  await page.getByRole('button', { name: 'How to play' }).click();
  await expect(footnoteHelp).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'How to play' })).toBeFocused();
  if (testInfo.project.name === 'iphone-14') {
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('game themes switch cleanly and sound stays gesture-driven and muted across reloads', async ({ page }, testInfo) => {
  await page.addInitScript(() => {
    const instrumentedWindow = window as Window & { __audioContexts?: number; __soundStarts?: number };
    instrumentedWindow.__audioContexts = 0;
    instrumentedWindow.__soundStarts = 0;
    const NativeAudioContext = window.AudioContext;
    if (NativeAudioContext) {
      Object.defineProperty(window, 'AudioContext', { configurable: true, value: class extends NativeAudioContext {
        constructor(options?: AudioContextOptions) { super(options); instrumentedWindow.__audioContexts = (instrumentedWindow.__audioContexts ?? 0) + 1; }
      } });
      const nativeStart = AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start = function (...args: [when?: number, offset?: number, duration?: number]) {
        instrumentedWindow.__soundStarts = (instrumentedWindow.__soundStarts ?? 0) + 1;
        return nativeStart.apply(this, args);
      };
    }
  });
  await page.reload();
  const soundCount = () => page.evaluate(() => (window as Window & { __soundStarts?: number }).__soundStarts ?? 0);
  expect(await soundCount()).toBe(0);
  const accent = async () => page.locator('.app-shell').evaluate((shell) => getComputedStyle(shell).getPropertyValue('--theme-accent').trim());
  const panelSurface = async () => page.locator('.question-card').evaluate((card) => `${getComputedStyle(card).backgroundImage}|${getComputedStyle(card.querySelector('h2')!).color}`);
  const accents = [await accent()];
  const surfaces = [await panelSurface()];
  const expectPhoneFits = async () => {
    if (testInfo.project.name === 'iphone-14') expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  };
  expect(await page.locator('.app-shell').getAttribute('data-theme')).toBe('collector');
  await expectPhoneFits();
  await page.getByRole('button', { name: 'Turn sound off' }).click();
  await expect(page.getByRole('button', { name: 'Turn sound on' })).toHaveAttribute('aria-pressed', 'false');
  expect(await page.evaluate(() => localStorage.getItem('daily-puzzle-hub.sound.v1'))).toBe('off');
  await page.getByRole('button', { name: /Domino/ }).click();
  await page.getByRole('button', { name: /play the daily chainfall/i }).click();
  expect(await page.locator('.app-shell').getAttribute('data-theme')).toBe('domino');
  accents.push(await accent());
  surfaces.push(await panelSurface());
  await expectPhoneFits();
  expect(await soundCount()).toBe(0);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Turn sound on' })).toHaveAttribute('aria-pressed', 'false');
  await page.getByRole('button', { name: /Footnote/ }).click();
  expect(await page.locator('.app-shell').getAttribute('data-theme')).toBe('footnote');
  accents.push(await accent());
  surfaces.push(await panelSurface());
  expect(new Set(accents).size).toBe(3);
  expect(new Set(surfaces).size).toBe(3);
  expect(await soundCount()).toBe(0);
  await expectPhoneFits();
  await page.getByRole('button', { name: 'Turn sound on' }).click();
  await page.getByRole('button', { name: /Collector/ }).click();
  expect(await page.evaluate(() => (window as Window & { __audioContexts?: number }).__audioContexts ?? 0)).toBeGreaterThan(0);
  await page.getByRole('button', { name: /Domino/ }).click();
  const beforeTyping = await soundCount();
  const firstStop = page.getByRole('textbox', { name: 'Domino stop 1, planet group' });
  await firstStop.fill('inner planets');
  expect(await soundCount()).toBe(beforeTyping);
  await expect(page.getByRole('listbox')).toHaveCount(0);
  const beforeSelection = await soundCount();
  await firstStop.press('Enter');
  expect(await soundCount()).toBeGreaterThan(beforeSelection);
  for (const [index, name] of ['Venus', 'Solar System', 'The Sun'].entries()) {
    const input = page.getByRole('textbox', { name: `Domino stop ${index + 2}, ${['planet', 'system', 'star'][index]}` });
    await input.fill(name);
    await input.press('Enter');
  }
  const beforeScoring = await soundCount();
  await page.getByRole('button', { name: /check route/i }).click({ force: testInfo.project.name === 'iphone-14' });
  await expect(page.getByRole('region', { name: 'Route result' })).toContainText('/15 PTS');
  expect(await soundCount()).toBeGreaterThan(beforeScoring);
  await expectPhoneFits();
});

test('Domino builds and scores a four-stop sourced route', async ({ page }, testInfo) => {
  await page.getByRole('button', { name: /Domino/ }).click();
  await page.getByRole('button', { name: /play the daily chainfall/i }).click();
  const first = page.getByRole('textbox', { name: 'Domino stop 1, planet group' });
  await first.fill('inner planets');
  await expect(first).toHaveValue('inner planets');
  await expect(page.getByRole('listbox')).toHaveCount(0);
  await expect(page.locator('.domino-route')).not.toContainText('Inner planets');
  await expect(page.locator('.domino-card-grid')).toHaveCount(0);
  await expect(page.locator('.route-facts')).toHaveCount(0);
  await first.press('Enter');
  await expect(page.locator('.domino-route')).toContainText('Inner planets');
  await expect(page.getByRole('textbox', { name: 'Domino stop 2, planet' })).toBeVisible();
  const savedBeforeSubmit = await page.evaluate(() => JSON.parse(localStorage.getItem('daily-puzzle-hub.domino.v1') ?? '{}')['2026-12-25']);
  expect(savedBeforeSubmit).toMatchObject({ attempts: 0, score: 0, routeIds: ['inner-planets', '', '', ''] });
  for (const [index, name] of ['Venus', 'Solar System', 'The Sun'].entries()) {
    const input = page.getByRole('textbox', { name: `Domino stop ${index + 2}, ${['planet', 'system', 'star'][index]}` });
    await input.fill(name);
    await input.press('Enter');
    await expect(page.locator('.domino-route')).toContainText(name);
  }
  const submit = page.getByRole('button', { name: /check route/i });
  if (testInfo.project.name === 'iphone-14') await submit.click({ force: true });
  else await submit.click();
  await expect(page.getByRole('region', { name: 'Route result' })).toContainText('5/15 PTS');
  await expect(page.locator('.route-facts')).toContainText('Source');
  await expect(page.getByRole('region', { name: 'Route result' })).not.toContainText('Mercury → Earth');
});

test('Domino restores an existing saved route result', async ({ page }) => {
  await page.evaluate(() => localStorage.setItem('daily-puzzle-hub.domino.v1', JSON.stringify({
    '2026-12-25': { attempts: 1, score: 5, finished: true, routeIds: ['inner-planets', 'venus', 'solar-system', 'sun'], wildcardUsed: false },
  })));
  await page.reload();
  await page.getByRole('button', { name: /Domino/ }).click();
  await expect(page.getByRole('region', { name: 'Route result' })).toContainText('/15 PTS');
  await expect(page.locator('.domino-route')).toContainText('Inner planets');
});

test('Collector scores a general-knowledge round from the next UTC day', async ({ page }, testInfo) => {
  await page.clock.setFixedTime(new Date('2026-12-26T00:05:00Z'));
  await page.reload();
  await expect(page.getByRole('heading', { name: 'A map across familiar places' })).toBeVisible();
  await expect(page.locator('.category-label')).toContainText('Geography');
  await expect(page.locator('.trait-list')).toContainText('North America');
  await page.getByRole('button', { name: /play the daily skyward sprint/i }).click();
  for (const [index, answer] of ['Mexico', 'Japan', 'Nepal'].entries()) {
    await page.getByRole('textbox', { name: `country answer ${index + 1}` }).fill(answer);
  }
  await page.getByRole('textbox', { name: 'country answer 3' }).press('Enter');
  const submit = page.getByRole('button', { name: /submit and score/i });
  if (testInfo.project.name === 'iphone-14') await submit.click({ force: true });
  else await submit.click();
  await expect(page.locator('.round-score')).toContainText('/15 POINTS');
});

test('Domino presents a familiar landmark route on the next UTC day', async ({ page }, testInfo) => {
  await page.clock.setFixedTime(new Date('2026-12-26T00:05:00Z'));
  await page.reload();
  await page.getByRole('button', { name: /Domino/ }).click();
  await page.getByRole('button', { name: /play the daily chainfall/i }).click();
  await expect(page.getByRole('heading', { name: 'A landmark to the Moon' })).toBeVisible();
  await expect(page.locator('.domino-route')).toContainText('Eiffel Tower');
  const first = page.getByRole('textbox', { name: 'Domino stop 1, city' });
  await first.fill('Pari');
  await expect(first).toHaveValue('Pari');
  await expect(page.getByRole('listbox')).toHaveCount(0);
  await first.press('Enter');
  await expect(page.locator('.domino-route')).toContainText('Paris');
  const categoryHints = ['country', 'continent', 'planet'];
  for (const [index, name] of ['France', 'Europe', 'Earth'].entries()) {
    const input = page.getByRole('textbox', { name: `Domino stop ${index + 2}, ${categoryHints[index]}` });
    await input.fill(name);
    await input.press('Enter');
  }
  const submit = page.getByRole('button', { name: /check route/i });
  if (testInfo.project.name === 'iphone-14') await submit.click({ force: true });
  else await submit.click();
  await expect(page.getByRole('region', { name: 'Route result' })).toContainText('/15 PTS');
  await expect(page.locator('.route-facts')).toContainText('Paris is the capital of France');
});

test('future Domino continent route offers sourced regional alternatives and accepts a complete route', async ({ page }, testInfo) => {
  await page.clock.setFixedTime(new Date('2026-12-27T00:05:00Z'));
  await page.reload();
  await page.getByRole('button', { name: /Domino/ }).click();
  await page.getByRole('button', { name: /play the daily chainfall/i }).click();
  await expect(page.getByRole('heading', { name: 'Europe to the Moon' })).toBeVisible();
  await expect(page.locator('.domino-route')).toContainText('Europe');
  await expect(page.locator('.domino-route')).toContainText('The Moon');
  const route = ['Italy', 'Rome', 'Colosseum', 'Earth'];
  const categories = ['country', 'city', 'landmark', 'planet'];
  for (const [index, answer] of route.entries()) {
    const input = page.getByRole('textbox', { name: `Domino stop ${index + 1}, ${categories[index]}` });
    await input.fill(answer);
    await input.press('Enter');
  }
  const submit = page.getByRole('button', { name: /check route/i });
  if (testInfo.project.name === 'iphone-14') await submit.click({ force: true });
  else await submit.click();
  await expect(page.getByRole('region', { name: 'Route result' })).toContainText('/15 PTS');
  await expect(page.locator('.route-facts')).toContainText('Rome');
});

test('Domino accepts category hints out of order and applies wildcard scoring to a sourced route', async ({ page }, testInfo) => {
  await page.clock.setFixedTime(new Date('2027-01-09T00:05:00Z'));
  await page.reload();
  await page.getByRole('button', { name: /Domino/ }).click();
  await page.getByRole('button', { name: /play the daily chainfall/i }).click();
  await expect(page.getByRole('heading', { name: 'A gas giant detour' })).toBeVisible();
  const route = ['The Sun', 'Solar System', 'Saturn', 'Jupiter'];
  const hints = ['planet group', 'planet', 'system', 'star'];
  for (const [index, name] of route.entries()) {
    const input = page.getByRole('textbox', { name: `Domino stop ${index + 1}, ${hints[index]}` });
    await input.fill(name);
    await input.press('Enter');
    await expect(page.locator('.domino-route')).toContainText(name);
  }
  await page.getByRole('checkbox', { name: /spend wildcard/i }).check();
  const submit = page.getByRole('button', { name: /check route/i });
  if (testInfo.project.name === 'iphone-14') await submit.click({ force: true });
  else await submit.click();
  await expect(page.getByRole('region', { name: 'Route result' })).toContainText('/15 PTS');
});

test('Footnote accepts a verified connection and reveals sourced explanations', async ({ page }) => {
  await page.getByRole('button', { name: /Footnote/ }).click();
  await page.getByRole('button', { name: /play the daily fact flight/i }).click();
  await page.getByRole('textbox', { name: 'Your connection' }).fill('retrograde rotation');
  await page.getByRole('button', { name: /submit connection/i }).click();
  await expect(page.getByRole('region', { name: 'Connection result' })).toContainText('/9 PTS');
  await expect(page.locator('.footnote-reveal')).toContainText('east to west');
  await expect(page.locator('.footnote-reveal')).toContainText('Source');
});

test('Footnote keeps an unrecognized idea local and does not award a score', async ({ page }) => {
  await page.getByRole('button', { name: /Footnote/ }).click();
  await page.getByRole('button', { name: /play the daily fact flight/i }).click();
  await page.getByRole('textbox', { name: 'Your connection' }).fill('a made up connection');
  await page.getByRole('button', { name: /submit connection/i }).click();
  await page.getByRole('button', { name: /save this idea/i }).click();
  await page.getByRole('textbox', { name: /why might it connect/i }).fill('A possible supporting detail.');
  await page.getByRole('button', { name: /save local note/i }).click();
  await expect(page.getByRole('status')).toContainText('not sent to a reviewer');
  await expect(page.locator('.daily-stats')).toContainText('0 / 9 points');
  const saved = await page.evaluate(() => localStorage.getItem('daily-puzzle-hub.footnote.reviews.v1'));
  expect(saved).toContain('a made up connection');
});

test('Footnote accepts a common phrasing for a familiar next-day connection', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-26T00:05:00Z'));
  await page.reload();
  await page.getByRole('button', { name: /Footnote/ }).click();
  await page.getByRole('button', { name: /play the daily fact flight/i }).click();
  await expect(page.getByRole('heading', { name: 'In one city' })).toBeVisible();
  await page.getByRole('textbox', { name: 'Your connection' }).fill('located in Paris');
  await page.getByRole('button', { name: /submit connection/i }).click();
  await expect(page.getByRole('region', { name: 'Connection result' })).toContainText('/9 PTS');
  await expect(page.locator('.footnote-reveal')).toContainText('well-known landmark in Paris');
});

test('Footnote restores a previously rejected Paris guess without replaying the round', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-26T00:05:00Z'));
  await page.evaluate(() => localStorage.setItem('daily-puzzle-hub.footnote.v1', JSON.stringify({
    '2026-12-26': { hintUsed: false, attempted: true, finished: true, score: 1, guess: 'Paris', reviewSaved: true },
    '2026-12-25': { hintUsed: true, attempted: true, finished: true, score: 0, guess: 'not retrograde rotation', reviewSaved: false },
  })));
  await page.reload();
  await page.getByRole('button', { name: /Footnote/ }).click();
  await expect(page.getByRole('region', { name: 'Connection result' })).toContainText('/9 PTS');
  await expect(page.locator('.footnote-reveal h3')).toContainText('verified');
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('daily-puzzle-hub.footnote.v1') ?? '{}'));
  expect(saved['2026-12-26']).toMatchObject({ attempted: true, finished: true, score: 3, guess: 'Paris', reviewSaved: true });
  expect(saved['2026-12-25']).toMatchObject({ score: 0, guess: 'not retrograde rotation' });
});

test('Footnote keeps a valid typo unchanged until explicit scoring submission', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-26T00:05:00Z'));
  await page.reload();
  await page.getByRole('button', { name: /Footnote/ }).click();
  await page.getByRole('button', { name: /play the daily fact flight/i }).click();
  const answer = page.getByRole('textbox', { name: 'Your connection' });
  await answer.fill('Pariss');
  await expect(answer).toHaveValue('Pariss');
  await expect(page.getByRole('listbox')).toHaveCount(0);
  await page.getByRole('button', { name: /get a hint/i }).focus();
  await expect(answer).toHaveValue('Pariss');
  await expect(answer).not.toHaveAttribute('aria-invalid', 'true');
  await expect(page.locator('.daily-stats')).toContainText('0 / 9 points');
  await expect(page.getByText(/no verified connection matches yet/i)).toHaveCount(0);
  await page.getByRole('button', { name: /submit connection/i }).click();
  await expect(page.getByRole('region', { name: 'Connection result' })).toContainText('/9 PTS');
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('daily-puzzle-hub.footnote.v1') ?? '{}'));
  expect(saved['2026-12-26']).toMatchObject({ guess: 'Pariss', score: 6, baseScore: 3, bonusScore: 3, scoringVersion: 2 });
});

test('Footnote shows no correctness hint for a wrong guess before submission', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-26T00:05:00Z'));
  await page.reload();
  await page.getByRole('button', { name: /Footnote/ }).click();
  await page.getByRole('button', { name: /play the daily fact flight/i }).click();
  const answer = page.getByRole('textbox', { name: 'Your connection' });
  await answer.fill('London');
  await page.getByRole('button', { name: /get a hint/i }).focus();
  await expect(answer).toHaveValue('London');
  await expect(answer).not.toHaveAttribute('aria-invalid', 'true');
  await expect(page.getByText(/no verified connection matches yet/i)).toHaveCount(0);
  await expect(page.locator('.daily-stats')).toContainText('0 / 9 points');
  await page.getByRole('button', { name: /submit connection/i }).click();
  await expect(page.getByRole('status')).toContainText('not in today');
  await expect(page.locator('.daily-stats')).toContainText('0 / 9 points');
});
