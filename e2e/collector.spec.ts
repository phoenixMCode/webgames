import { expect, test, type Page } from '@playwright/test';

async function pickWithKeyboard(page: Page, label: string, query: string, canonical: string) {
  const field = page.getByRole('combobox', { name: label });
  await field.fill(query);
  await expect(page.getByRole('option', { name: canonical, exact: true })).toBeVisible();
  await expect(field).toHaveValue(query);
  await field.press('Enter');
  await expect(field).toHaveValue(canonical);
}

async function pickWithTouch(page: Page, label: string, query: string, canonical: string) {
  const field = page.getByRole('combobox', { name: label });
  await field.fill(query);
  const option = page.getByRole('option', { name: canonical, exact: true });
  await expect(option).toBeVisible();
  const optionBox = await option.boundingBox();
  expect(optionBox).not.toBeNull();
  expect(optionBox!.x).toBeGreaterThanOrEqual(0);
  expect(optionBox!.x + optionBox!.width).toBeLessThanOrEqual(page.viewportSize()!.width);
  await option.tap();
  await expect(field).toHaveValue(canonical);
}

async function completeRound(page: Page, roundIndex: number, answers: [string, string, string], touch: boolean) {
  const nav = page.getByRole('navigation', { name: 'Daily rounds' });
  await nav.getByRole('button').nth(roundIndex).click();
  const labels = roundIndex === 0 ? ['country answer 1', 'country answer 2', 'country answer 3']
    : roundIndex === 1 ? ['solar system object answer 1', 'solar system object answer 2', 'solar system object answer 3']
      : ['heritage site answer 1', 'heritage site answer 2', 'heritage site answer 3'];
  const queries = roundIndex === 1 ? ['Mercuury', 'Venus', 'Jupiter'] : answers;
  for (let index = 0; index < answers.length; index += 1) {
    if (touch) await pickWithTouch(page, labels[index], queries[index], answers[index]);
    else await pickWithKeyboard(page, labels[index], queries[index], answers[index]);
  }
  await page.getByRole('button', { name: /submit and score/i }).click();
  await expect(page.locator('.score-reveal')).toContainText('5/5');
}

test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-25T12:00:00Z') });
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.getByRole('dialog', { name: 'How to play Collector' }).getByRole('button', { name: /got it/i }).click();
});

test('scores all three rounds with keyboard search and persists the final spoiler-free score', async ({ page }) => {
  await completeRound(page, 0, ['France', 'Germany', 'Austria'], false);
  await completeRound(page, 1, ['Mercury', 'Venus', 'Jupiter'], false);
  await completeRound(page, 2, ['Pyramids of Giza', 'Colosseum', 'Great Wall of China'], false);

  await expect(page.getByRole('region', { name: 'Cumulative score' })).toContainText('15 / 15 points');
  await expect(page.locator('.finish-stats')).toContainText('1 day streak');
  await expect(page.getByRole('button', { name: /share spoiler-free score/i })).toBeVisible();
  await expect(page.locator('.score-preview')).not.toContainText('France');
  await expect(page.locator('.score-preview')).toContainText('15/15 points');

  const horizontalOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(horizontalOverflow).toBe(false);
});

test('search dropdown remains within the iPhone viewport and supports touch selection', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'iphone-14', 'Touch selection and mobile layout are checked on iPhone 14.');
  await completeRound(page, 0, ['France', 'Germany', 'Austria'], true);
  await completeRound(page, 1, ['Mercury', 'Venus', 'Jupiter'], true);
  await completeRound(page, 2, ['Pyramids of Giza', 'Colosseum', 'Great Wall of China'], true);
  await expect(page.getByRole('region', { name: 'Cumulative score' })).toContainText('15 / 15 points');
  await expect(page.locator('.finish-stats')).toContainText('1 day streak');
  const box = await page.locator('.question-card').boundingBox();
  expect(box).not.toBeNull();
  const viewportWidth = page.viewportSize()!.width;
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(viewportWidth);
  const horizontalOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(horizontalOverflow).toBe(false);
});
