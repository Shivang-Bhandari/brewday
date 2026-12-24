import { expect, test, type Page } from '@playwright/test';

import {
  chooseRadioByKeyboard,
  expectNoAxeViolations,
  fixClock,
  tabTo,
  todayCard,
} from './support/brewday';

/*
 * Wave 3 brief section 4, "First-time flow": brew settings, three coffees with age chips,
 * rank, mark Thursday heavy, reveal, and land on Today with a pick and a reason, in under
 * two minutes. Axe runs on every step. A second run does the same with the keyboard only.
 * Starts from an empty database (each test gets a fresh browser context).
 */
test.use({ reducedMotion: 'reduce' });

const COFFEES = [
  { name: 'Monsoon Valley Honey', age: '2 weeks' },
  { name: 'Shade Grove Washed', age: '3 to 4 weeks' },
  { name: 'Red Earth Natural', age: 'This week' },
] as const;
const NAMES = COFFEES.map((c) => c.name);
const TWO_MINUTES = 120_000;

/** The pick on Today: a card named after one of the coffees, with its reason. */
async function expectPickWithReason(page: Page) {
  await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
  const card = page.getByRole('main').getByRole('region').first();
  await expect(card).toBeVisible();
  const text = await card.innerText();
  const pick = NAMES.find((n) => text.includes(n));
  expect(pick, 'Today shows one of the three coffees').toBeTruthy();
  await expect(
    todayCard(page, pick ?? '').getByRole('button', { name: 'Brewed it' }),
  ).toBeVisible();
  // The reason comes from the planner, for example "In its best days, and it keeps the
  // week varied." or "Thursday looks heavy, so it gets your favourite …".
  await expect(todayCard(page, pick ?? '').getByText(/best|heavy|favourite|varied/)).toBeVisible();
}

function recordElapsed(label: string, ms: number) {
  test.info().annotations.push({ type: label, description: `${(ms / 1000).toFixed(1)} s` });
  console.log(`${label}: ${(ms / 1000).toFixed(1)} s (${test.info().project.name})`);
}

test('first-time flow: a new user reaches Today with a pick and a reason in under two minutes', async ({
  page,
}) => {
  await fixClock(page);
  const started = Date.now();

  // Step 1: how you brew.
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: 'Welcome to Brewday' })).toBeVisible();
  await expectNoAxeViolations(page);
  await page.getByRole('radio', { name: '1 cup' }).click();
  await page.getByRole('radio', { name: /^AeroPress, 2 minutes 30 seconds$/ }).click();
  await page.getByRole('button', { name: 'Next' }).click();

  // Step 2: three coffees with age chips.
  await expect(page.getByRole('heading', { level: 1, name: 'Add your coffees' })).toBeVisible();
  await page.getByRole('button', { name: 'Add another coffee' }).click();
  const rows = page.getByRole('group', { name: /^Coffee \d$/ });
  await expect(rows).toHaveCount(3);
  for (const [i, coffee] of COFFEES.entries()) {
    await rows.nth(i).getByRole('textbox', { name: 'Name' }).fill(coffee.name);
    await rows.nth(i).getByRole('radio', { name: coffee.age }).click();
  }
  await expectNoAxeViolations(page);
  await page.getByRole('button', { name: 'Next' }).click();

  // Step 3: rank (drag handle moved by keyboard, as dnd-kit supports).
  await expect(page.getByRole('heading', { level: 1, name: 'Rank them' })).toBeVisible();
  await expectNoAxeViolations(page);
  await page.getByRole('button', { name: 'Reorder Red Earth Natural' }).focus();
  await page.keyboard.press('Space');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Space');
  await page.getByRole('button', { name: 'Next' }).click();

  // Step 4: Thursday is a hard day.
  await expect(page.getByRole('heading', { level: 1, name: 'Mark the hard days' })).toBeVisible();
  await expectNoAxeViolations(page);
  const thursday = page.getByRole('switch', { name: 'Thursday 17 Dec' });
  await thursday.click();
  await expect(thursday).toBeChecked();
  await page.getByRole('button', { name: 'Show my week' }).click();

  // Step 5: the reveal.
  await expect(page.getByRole('heading', { level: 1, name: 'Your first pick' })).toBeVisible();
  await expect(page.getByRole('list', { name: 'Your week' })).toBeVisible();
  await expectNoAxeViolations(page);
  await page.getByRole('button', { name: 'Start' }).click();

  // Today.
  await expect(page).toHaveURL(/\/$/);
  await expectPickWithReason(page);
  const elapsed = Date.now() - started;
  await expectNoAxeViolations(page);
  recordElapsed('first-time flow, real elapsed', elapsed);
  expect(elapsed).toBeLessThan(TWO_MINUTES);
});

test('first-time flow by keyboard only (no pointer), with axe on every step', async ({ page }) => {
  await fixClock(page);
  const started = Date.now();
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: 'Welcome to Brewday' })).toBeVisible();
  await expectNoAxeViolations(page);

  // Step 1.
  await chooseRadioByKeyboard(
    page,
    page.getByRole('radiogroup', { name: 'Cups a day' }),
    page.getByRole('radio', { name: '1 cup' }),
  );
  await chooseRadioByKeyboard(
    page,
    page.getByRole('radiogroup', { name: 'Your usual method' }),
    page.getByRole('radio', { name: /^AeroPress, 2 minutes 30 seconds$/ }),
  );
  await tabTo(page, page.getByRole('button', { name: 'Next' }));
  await page.keyboard.press('Enter');

  // Step 2.
  await expect(page.getByRole('heading', { level: 1, name: 'Add your coffees' })).toBeFocused();
  await tabTo(page, page.getByRole('button', { name: 'Add another coffee' }));
  await page.keyboard.press('Enter');
  const rows = page.getByRole('group', { name: /^Coffee \d$/ });
  await expect(rows).toHaveCount(3);
  for (const [i, coffee] of COFFEES.entries()) {
    await tabTo(page, rows.nth(i).getByRole('textbox', { name: 'Name' }));
    await page.keyboard.type(coffee.name);
    await chooseRadioByKeyboard(
      page,
      rows.nth(i).getByRole('radiogroup', { name: 'Roasted' }),
      rows.nth(i).getByRole('radio', { name: coffee.age }),
    );
  }
  await expectNoAxeViolations(page);
  await tabTo(page, page.getByRole('button', { name: 'Next' }));
  await page.keyboard.press('Enter');

  // Step 3: move the third coffee up one place.
  await expect(page.getByRole('heading', { level: 1, name: 'Rank them' })).toBeVisible();
  await expectNoAxeViolations(page);
  await tabTo(page, page.getByRole('button', { name: 'Reorder Red Earth Natural' }));
  await page.keyboard.press('Space');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Space');
  await tabTo(page, page.getByRole('button', { name: 'Next' }));
  await page.keyboard.press('Enter');

  // Step 4.
  await expect(page.getByRole('heading', { level: 1, name: 'Mark the hard days' })).toBeVisible();
  await expectNoAxeViolations(page);
  const thursday = page.getByRole('switch', { name: 'Thursday 17 Dec' });
  await tabTo(page, thursday);
  await page.keyboard.press('Space');
  await expect(thursday).toBeChecked();
  await tabTo(page, page.getByRole('button', { name: 'Show my week' }));
  await page.keyboard.press('Enter');

  // Step 5.
  await expect(page.getByRole('heading', { level: 1, name: 'Your first pick' })).toBeVisible();
  await expectNoAxeViolations(page);
  await tabTo(page, page.getByRole('button', { name: 'Start' }));
  await page.keyboard.press('Enter');

  await expect(page).toHaveURL(/\/$/);
  await expectPickWithReason(page);
  await expectNoAxeViolations(page);
  recordElapsed('first-time flow by keyboard, real elapsed', Date.now() - started);
});
