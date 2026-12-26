import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-25T12:00:00Z') });
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
});

test('first-visit instructions are separate per game, dismissible, and reopen from help', async ({ page }, testInfo) => {
  const collectorHelp = page.getByRole('dialog', { name: 'How to play Collector' });
  await expect(collectorHelp).toBeVisible();
  await expect(collectorHelp).toContainText('Press Play once');
  expect(await collectorHelp.locator('button[aria-label="Close how to play"]').evaluate((element) => element === document.activeElement)).toBe(true);
  await page.keyboard.press('Escape');
  await expect(collectorHelp).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem('daily-puzzle-hub.help.collector.v1'))).toBe('seen');
  await page.getByRole('button', { name: '02 Domino' }).click();
  const dominoHelp = page.getByRole('dialog', { name: 'How to play Domino' });
  await expect(dominoHelp).toBeVisible();
  await expect(dominoHelp).toContainText('last letter');
  await dominoHelp.getByRole('button', { name: /got it/i }).click();
  await page.getByRole('button', { name: '03 Footnote' }).click();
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
    return getComputedStyle(scene).zIndex === '-1' && getComputedStyle(scene).pointerEvents === 'none' && getComputedStyle(card).backdropFilter.includes('blur');
  }, selector);
  const accents = [await accent()];
  expect(await sceneBehindPrompt('.collector-sky')).toBe(true);
  await page.getByRole('button', { name: 'Turn sound off' }).click();
  await expect(page.getByRole('button', { name: 'Turn sound on' })).toHaveAttribute('aria-pressed', 'false');
  expect(await page.evaluate(() => localStorage.getItem('daily-puzzle-hub.sound.v1'))).toBe('off');
  await page.getByRole('button', { name: '02 Domino' }).click();
  await page.getByRole('dialog', { name: 'How to play Domino' }).getByRole('button', { name: /got it/i }).click();
  await expect(page.locator('.domino-landscape')).toBeVisible({ timeout: 20_000 });
  accents.push(await accent());
  expect(await sceneBehindPrompt('.domino-landscape')).toBe(true);
  await page.getByRole('button', { name: '03 Footnote' }).click();
  await page.getByRole('dialog', { name: 'How to play Footnote' }).getByRole('button', { name: /got it/i }).click();
  accents.push(await accent());
  expect(await sceneBehindPrompt('.archive-atmosphere')).toBe(true);
  expect(new Set(accents).size).toBe(3);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Turn sound on' })).toHaveAttribute('aria-pressed', 'false');
  if (testInfo.project.name === 'iphone-14') expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('reduced-motion users still receive the earned score without decorative result motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.getByRole('dialog', { name: 'How to play Collector' }).getByRole('button', { name: /got it/i }).click();
  await page.getByRole('button', { name: /play the daily skyward sprint/i }).click();
  for (const [index, answer] of ['France','Germany','Austria'].entries()) await page.getByRole('textbox').nth(index).fill(answer);
  await page.getByRole('button', { name: /submit and score/i }).click();
  await page.clock.runFor(400);
  await expect(page.locator('.compact-result')).toBeVisible();
  expect(await page.locator('.compact-result .result-scene span').first().evaluate((element) => getComputedStyle(element).animationName)).toBe('none');
  await page.clock.runFor(600);
  await expect(page.locator('.daily-stats b').first()).not.toHaveText('0');
});
