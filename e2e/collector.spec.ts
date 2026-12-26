import { expect, test, type Page } from '@playwright/test';

async function completeRound(page: Page, roundIndex: number, answers: [string, string, string], useTab = false) {
  const nav = page.getByRole('navigation', { name: 'Daily rounds' });
  await nav.getByRole('button').nth(roundIndex).click();
  await page.getByRole('button', { name: /play the daily skyward sprint/i }).click();
  const labels = roundIndex === 0 ? ['country answer 1', 'country answer 2', 'country answer 3']
    : roundIndex === 1 ? ['solar system object answer 1', 'solar system object answer 2', 'solar system object answer 3']
      : ['heritage site answer 1', 'heritage site answer 2', 'heritage site answer 3'];
  const inputs = labels.map((label) => page.getByRole('textbox', { name: label }));
  const queries = roundIndex === 1 ? ['Mercuury', 'Venus', 'Jupiter'] : answers;
  for (let index = 0; index < answers.length; index += 1) {
    await inputs[index].fill(queries[index]);
    await expect(inputs[index]).toHaveValue(queries[index]);
    await expect(page.getByRole('listbox')).toHaveCount(0);
    if (index === 0 || (useTab && index === 1)) {
      await inputs[index].press(useTab && index === 1 ? 'Tab' : 'Enter');
      await expect(inputs[index]).toHaveValue(answers[index]);
    }
  }
  await page.getByRole('button', { name: /submit and score/i }).click();
  await expect(page.locator('.score-reveal')).toContainText('Every trait collected');
}

test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-25T12:00:00Z') });
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.getByRole('dialog', { name: 'How to play Collector' }).getByRole('button', { name: /got it/i }).click();
});

test('scores all three rounds with completed-field canonicalization and persists the spoiler-free score', async ({ page }) => {
  await completeRound(page, 0, ['France', 'Germany', 'Austria']);
  await completeRound(page, 1, ['Mercury', 'Venus', 'Jupiter']);
  await completeRound(page, 2, ['Pyramids of Giza', 'Colosseum', 'Great Wall of China']);

  await expect(page.getByRole('region', { name: 'Cumulative score' })).toContainText('/ 45 points');
  await expect(page.locator('.finish-stats')).toContainText('1 day streak');
  await expect(page.getByRole('button', { name: /share spoiler-free score/i })).toBeVisible();
  await expect(page.locator('.score-preview')).not.toContainText('France');
  await expect(page.locator('.score-preview')).toContainText('/45 points');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test('mobile fields have no suggestions and canonicalize on Enter and Tab', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'iphone-14', 'The mobile keyboard flow is checked on iPhone 14.');
  await completeRound(page, 0, ['France', 'Germany', 'Austria'], true);
  await completeRound(page, 1, ['Mercury', 'Venus', 'Jupiter'], true);
  await completeRound(page, 2, ['Pyramids of Giza', 'Colosseum', 'Great Wall of China'], true);
  await expect(page.getByRole('region', { name: 'Cumulative score' })).toContainText('/ 45 points');
  const box = await page.locator('.question-card').boundingBox();
  expect(box).not.toBeNull();
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(390);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test('scores the reported Jamaica, United States, Japan trio as four of five', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-26T00:05:00Z'));
  await page.reload();
  await expect(page.getByRole('heading', { name: 'A map across familiar places' })).toBeVisible();
  await page.getByRole('button', { name: /play the daily skyward sprint/i }).click();
  const first = page.getByRole('textbox', { name: 'country answer 1' });
  await first.fill('Jamaica');
  await expect(first).toHaveValue('Jamaica');
  await expect(page.getByRole('listbox')).toHaveCount(0);
  await first.press('Enter');
  await expect(first).toHaveValue('Jamaica');
  await expect(page.locator('.daily-stats')).toContainText('0 / 45 points');

  const second = page.getByRole('textbox', { name: 'country answer 2' });
  await second.fill('united states');
  await second.press('Tab');
  await expect(second).toHaveValue('United States');
  const third = page.getByRole('textbox', { name: 'country answer 3' });
  await third.fill('japan');
  await page.getByRole('button', { name: /submit and score/i }).click();

  await expect(page.locator('.round-score')).toContainText('4/15');
  await expect(page.locator('.result-summary')).toContainText('North America, Asia, Island country, Has territory in the tropics');
  await expect(page.locator('.result-summary')).toContainText('Landlocked');
});

test('loads the large food bank locally only when a food question opens', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-26T12:00:00Z') });
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.getByRole('dialog', { name: 'How to play Collector' }).getByRole('button', { name: /got it/i }).click();
  const initialFoodChunk = await page.evaluate(() => performance.getEntriesByType('resource').some((entry) => entry.name.includes('foods-fndds-open')));
  expect(initialFoodChunk).toBe(false);
  await page.getByRole('button', { name: /play the daily skyward sprint/i }).click();
  for (const [index, answer] of ['Jamaica', 'United States', 'Japan'].entries()) await page.getByRole('textbox', { name: `country answer ${index + 1}` }).fill(answer);
  await page.getByRole('button', { name: /submit and score/i }).click();
  await page.getByRole('navigation', { name: 'Daily rounds' }).getByRole('button').nth(1).click();
  await page.getByRole('button', { name: /play the daily skyward sprint/i }).click();
  const input = page.getByRole('textbox', { name: 'food answer 1' });
  await input.fill('Injerra, Ethiopian bread');
  await input.press('Enter');
  await expect(input).toHaveValue('Injera, Ethiopian bread');
});

test('scores the expanded December 26 animal prompt from distinct familiar animals', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-26T12:00:00Z') });
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.getByRole('dialog', { name: 'How to play Collector' }).getByRole('button', { name: /got it/i }).click();
  await page.getByRole('button', { name: /play the daily skyward sprint/i }).click();
  for (const [index, answer] of ['Jamaica', 'United States', 'Japan'].entries()) await page.getByRole('textbox', { name: `country answer ${index + 1}` }).fill(answer);
  await page.getByRole('button', { name: /submit and score/i }).click();
  await page.getByRole('navigation', { name: 'Daily rounds' }).getByRole('button').nth(1).click();
  await page.getByRole('button', { name: /play the daily skyward sprint/i }).click();
  for (const [index, answer] of ['Apple', 'Bread', 'Tea'].entries()) await page.getByRole('textbox', { name: `food answer ${index + 1}` }).fill(answer);
  await page.getByRole('button', { name: /submit and score/i }).click();
  await page.getByRole('navigation', { name: 'Daily rounds' }).getByRole('button').nth(2).click();
  await page.getByRole('button', { name: /play the daily skyward sprint/i }).click();
  for (const [index, answer] of ['Penguin', 'Frog', 'Butterfly'].entries()) {
    await page.getByRole('textbox', { name: `animal answer ${index + 1}` }).fill(answer);
  }
  await page.getByRole('button', { name: /submit and score/i }).click();
  await expect(page.locator('.score-reveal')).toContainText('Every trait collected');
});

test('accepts the expanded December 27 sports bank in a perfect distinct-answer trio', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-27T12:00:00Z') });
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.getByRole('dialog', { name: 'How to play Collector' }).getByRole('button', { name: /got it/i }).click();
  await page.getByRole('button', { name: /play the daily skyward sprint/i }).click();
  for (const [index, answer] of ['Pencil', 'Clock', 'Computer'].entries()) await page.getByRole('textbox', { name: `object answer ${index + 1}` }).fill(answer);
  await page.getByRole('button', { name: /submit and score/i }).click();
  await page.getByRole('navigation', { name: 'Daily rounds' }).getByRole('button').nth(1).click();
  await page.getByRole('button', { name: /play the daily skyward sprint/i }).click();
  for (const [index, answer] of ['Basketball', 'Lacrosse', 'Surfing'].entries()) {
    await page.getByRole('textbox', { name: `sport answer ${index + 1}` }).fill(answer);
  }
  await page.getByRole('button', { name: /submit and score/i }).click();
  await expect(page.locator('.score-reveal')).toContainText('Every trait collected');
});

test('unknown Collector answers remain unchanged and do not consume a score', async ({ page }) => {
  await page.getByRole('button', { name: /play the daily skyward sprint/i }).click();
  const first = page.getByRole('textbox', { name: 'country answer 1' });
  await first.fill('Atlantis');
  await first.press('Enter');
  await expect(first).toHaveValue('Atlantis');
  await expect(page.getByText(/Not recognized as a country/)).toBeVisible();
  await page.getByRole('textbox', { name: 'country answer 2' }).fill('France');
  await page.getByRole('textbox', { name: 'country answer 3' }).fill('Germany');
  await page.getByRole('button', { name: /submit and score/i }).click();
  await expect(page.getByRole('status')).toContainText('Check the highlighted answer fields');
  await expect(page.locator('.daily-stats')).toContainText('0 / 45 points');
});

test('Skyward Sprint starts on click, preserves its deadline and draft, then scores once at zero', async ({ page }) => {
  await expect(page.locator('.progress-label')).toContainText('NOT STARTED');
  await page.getByRole('button', { name: /play the daily skyward sprint/i }).click();
  await expect(page.getByRole('timer')).toHaveAttribute('aria-label', '60 seconds remaining');
  const first = page.getByRole('textbox', { name: 'country answer 1' });
  await first.fill('France');
  const savedBeforeReload = await page.evaluate(() => JSON.parse(localStorage.getItem('daily-puzzle-hub.collector.v3') ?? 'null'));
  const deadline = savedBeforeReload.days['2026-12-25']['geo-01'].deadlineAt;
  await page.reload();
  await expect(page.getByRole('textbox', { name: 'country answer 1' })).toHaveValue('France');
  const savedAfterReload = await page.evaluate(() => JSON.parse(localStorage.getItem('daily-puzzle-hub.collector.v3') ?? 'null'));
  expect(savedAfterReload.days['2026-12-25']['geo-01'].deadlineAt).toBe(deadline);
  await page.clock.runFor(60_000);
  await expect(page.locator('.score-reveal')).toContainText('0/15 PTS');
  const submitted = await page.evaluate(() => JSON.parse(localStorage.getItem('daily-puzzle-hub.collector.v3') ?? 'null'));
  expect(submitted.days['2026-12-25']['geo-01'].submitted).toBe(true);
  expect(submitted.days['2026-12-25']['geo-01'].score).toBe(0);
});
