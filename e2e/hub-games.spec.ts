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
  await page.getByRole('button', { name: /check route/i }).click();
  await expect(page.getByRole('region', { name: 'Route result' })).toContainText('5/5');
  await expect(page.locator('.route-facts')).toContainText('Source');
  await expect(page.getByRole('region', { name: 'Route result' })).not.toContainText('Mercury → Earth');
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
