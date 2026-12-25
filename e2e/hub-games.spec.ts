import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-25T12:00:00Z') });
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
});

test('Domino builds and scores a four-stop sourced route', async ({ page }, testInfo) => {
  await page.getByRole('button', { name: /Domino/ }).click();
  for (const name of ['Inner planets', 'Venus', 'Solar System', 'The Sun']) {
    const card = page.getByRole('button', { name: new RegExp(name) });
    if (testInfo.project.name === 'iphone-14') await card.click({ force: true });
    else await card.click();
    await expect(page.locator('.domino-route')).toContainText(name);
  }
  const submit = page.getByRole('button', { name: /check route/i });
  if (testInfo.project.name === 'iphone-14') await submit.click({ force: true });
  else await submit.click();
  await expect(page.getByRole('region', { name: 'Route result' })).toContainText('5/5');
  await expect(page.locator('.route-facts')).toContainText('Source');
  await expect(page.getByRole('region', { name: 'Route result' })).not.toContainText('Mercury → Earth');
});

test('Collector scores a general-knowledge round from the next UTC day', async ({ page }, testInfo) => {
  await page.clock.setFixedTime(new Date('2026-12-26T00:05:00Z'));
  await page.reload();
  await expect(page.getByRole('heading', { name: 'A map across familiar places' })).toBeVisible();
  await expect(page.locator('.category-label')).toContainText('Geography');
  await expect(page.locator('.trait-list')).toContainText('North America');
  for (const [index, answer] of ['Mexico', 'Japan', 'Nepal'].entries()) {
    await page.getByRole('combobox', { name: `country answer ${index + 1}` }).fill(answer);
  }
  await page.getByRole('combobox', { name: 'country answer 3' }).press('Escape');
  const submit = page.getByRole('button', { name: /submit and score/i });
  if (testInfo.project.name === 'iphone-14') await submit.click({ force: true });
  else await submit.click();
  await expect(page.locator('.round-score')).toContainText('5/5');
});

test('Domino presents a familiar landmark route on the next UTC day', async ({ page }, testInfo) => {
  await page.clock.setFixedTime(new Date('2026-12-26T00:05:00Z'));
  await page.reload();
  await page.getByRole('button', { name: /Domino/ }).click();
  await expect(page.getByRole('heading', { name: 'A landmark to the Moon' })).toBeVisible();
  await expect(page.locator('.domino-route')).toContainText('Eiffel Tower');
  for (const name of ['Paris', 'France', 'Europe', 'Earth']) {
    const card = page.locator('.domino-node-card').filter({ hasText: name });
    if (testInfo.project.name === 'iphone-14') await card.click({ force: true });
    else await card.click();
  }
  const submit = page.getByRole('button', { name: /check route/i });
  if (testInfo.project.name === 'iphone-14') await submit.click({ force: true });
  else await submit.click();
  await expect(page.getByRole('region', { name: 'Route result' })).toContainText('5/5');
  await expect(page.locator('.route-facts')).toContainText('Paris is the capital of France');
});

test('Footnote accepts a verified connection and reveals sourced explanations', async ({ page }) => {
  await page.getByRole('button', { name: /Footnote/ }).click();
  await page.getByRole('textbox', { name: 'Your connection' }).fill('retrograde rotation');
  await page.getByRole('button', { name: /submit connection/i }).click();
  await expect(page.getByRole('region', { name: 'Connection result' })).toContainText('3/3');
  await expect(page.locator('.footnote-reveal')).toContainText('east to west');
  await expect(page.locator('.footnote-reveal')).toContainText('Source');
});

test('Footnote keeps an unrecognized idea local and does not award a score', async ({ page }) => {
  await page.getByRole('button', { name: /Footnote/ }).click();
  await page.getByRole('textbox', { name: 'Your connection' }).fill('a made up connection');
  await page.getByRole('button', { name: /submit connection/i }).click();
  await page.getByRole('button', { name: /save this idea/i }).click();
  await page.getByRole('textbox', { name: /why might it connect/i }).fill('A possible supporting detail.');
  await page.getByRole('button', { name: /save local note/i }).click();
  await expect(page.getByRole('status')).toContainText('not sent to a reviewer');
  await expect(page.locator('.daily-stats')).toContainText('0 / 3 points');
  const saved = await page.evaluate(() => localStorage.getItem('daily-puzzle-hub.footnote.reviews.v1'));
  expect(saved).toContain('a made up connection');
});

test('Footnote accepts a common phrasing for a familiar next-day connection', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-26T00:05:00Z'));
  await page.reload();
  await page.getByRole('button', { name: /Footnote/ }).click();
  await expect(page.getByRole('heading', { name: 'In one city' })).toBeVisible();
  await page.getByRole('textbox', { name: 'Your connection' }).fill('located in Paris');
  await page.getByRole('button', { name: /submit connection/i }).click();
  await expect(page.getByRole('region', { name: 'Connection result' })).toContainText('3/3');
  await expect(page.locator('.footnote-reveal')).toContainText('well-known landmark in Paris');
});
