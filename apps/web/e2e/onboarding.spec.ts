import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/*
 * The first-time flow (wave 2 brief section 1) in a real browser: every step passes axe,
 * the flow ends on Today, and a reload mid-flow resumes on the same step.
 * The timing check (about two minutes to the first pick) is wave 3's job, not here.
 */
test.use({ reducedMotion: 'reduce' });

async function noAxeViolations(page: Page) {
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
}

async function toRankStep(page: Page) {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: 'Welcome to Brewday' })).toBeVisible();
  await noAxeViolations(page);
  await page.getByRole('radio', { name: '2 cups' }).click();
  await page.getByRole('button', { name: 'Next' }).click();

  await expect(page.getByRole('heading', { level: 1, name: 'Add your coffees' })).toBeFocused();
  const rows = page.getByRole('group', { name: /^Coffee \d$/ });
  await rows.nth(0).getByRole('textbox', { name: 'Name' }).fill('Monsoon Valley Honey');
  await rows.nth(0).getByRole('radio', { name: '2 weeks' }).click();
  await rows.nth(1).getByRole('textbox', { name: 'Name' }).fill('Shade Grove Washed');
  await rows.nth(1).getByRole('radio', { name: '3 to 4 weeks' }).click();
  await noAxeViolations(page);
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Rank them' })).toBeVisible();
}

test('a new user reaches their first pick and Today, with no axe violations on any step', async ({
  page,
}) => {
  await toRankStep(page);
  await noAxeViolations(page);
  // Keyboard only: lift, move down, drop.
  await page.getByRole('button', { name: 'Reorder Monsoon Valley Honey' }).focus();
  await page.keyboard.press('Space');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Space');
  await page.getByRole('button', { name: 'Next' }).click();

  await expect(page.getByRole('heading', { level: 1, name: 'Mark the hard days' })).toBeVisible();
  await noAxeViolations(page);
  await page.getByRole('switch').nth(3).click();
  await page.getByRole('button', { name: 'Show my week' }).click();

  await expect(page.getByRole('heading', { level: 1, name: 'Your first pick' })).toBeVisible();
  await expect(page.getByRole('list', { name: 'Your week' })).toBeVisible();
  await noAxeViolations(page);
  await page.getByRole('button', { name: 'Start' }).click();

  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
});

test('a reload on step 3 resumes on step 3 with the coffees kept', async ({ page }) => {
  await toRankStep(page);
  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: 'Rank them' })).toBeVisible();
  await expect(page).toHaveURL(/\/onboarding\/rank$/);
  const list = page.getByRole('list', { name: 'Your coffees, favourite first' });
  await expect(list.getByRole('listitem')).toHaveCount(2);
});
