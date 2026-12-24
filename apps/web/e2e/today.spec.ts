import { expect, test } from '@playwright/test';

import type { Assignment, LogEntry } from '../src/contracts';
import { bags6 } from '../src/fixtures';
import {
  expectNoAxeViolations,
  firstPickName,
  fixClock,
  gramsLeftOn,
  MONDAY,
  readTable,
  rotation6Seed,
  seed,
  todayCard,
  TUESDAY,
} from './support/brewday';

/*
 * Wave 3 brief section 4: daily use, swap, stale warning and day change, on the rotation6
 * fixture, with the clock at Monday 14 Dec 2026, 07:00 IST.
 */
test.use({ reducedMotion: 'reduce' });

const NAMES = bags6.map((b) => b.name);

test.beforeEach(async ({ page }) => {
  await fixClock(page);
});

test('daily use: Brewed it, Undo, Brewed it again, thumbs up', async ({ page }) => {
  await seed(page, rotation6Seed());
  await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
  const name = await firstPickName(page, NAMES);
  const bag = bags6.find((b) => b.name === name);
  const dose = bag?.doseGrams ?? 0;
  const card = todayCard(page, name);
  const before = await gramsLeftOn(card);
  await expectNoAxeViolations(page);

  await card.getByRole('button', { name: 'Brewed it' }).click();
  await expect(card.getByText('Brewed', { exact: true })).toBeVisible();
  expect(await gramsLeftOn(card)).toBe(before - dose);
  await expectNoAxeViolations(page);

  await card.getByRole('button', { name: `Undo brewing ${name}` }).click();
  await expect(card.getByRole('button', { name: 'Brewed it' })).toBeVisible();
  expect(await gramsLeftOn(card)).toBe(before);

  await card.getByRole('button', { name: 'Brewed it' }).click();
  await expect(card.getByText('Brewed', { exact: true })).toBeVisible();
  // One dose in all, not two.
  expect(await gramsLeftOn(card)).toBe(before - dose);

  await card.getByRole('button', { name: 'I liked it' }).click();
  await expect(card.getByText('You liked it.')).toBeVisible();
  await expectNoAxeViolations(page);

  const log = await readTable<LogEntry>(page, 'log');
  const today = log
    .filter((e) => e.type !== 'bag_added')
    .sort((a, b) => a.at.localeCompare(b.at))
    .map((e) => e.type);
  expect(today).toEqual(['brewed', 'unbrewed', 'brewed', 'rated']);
});

test('swap with reason "No time": Today shows the chosen bag, the slot is locked, tomorrow still planned', async ({
  page,
}) => {
  await seed(page, rotation6Seed());
  await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
  const planned = await firstPickName(page, NAMES);

  await todayCard(page, planned).getByRole('button', { name: 'Swap' }).click();
  const sheet = page.getByRole('dialog', { name: 'Swap this cup' });
  await expect(sheet).toBeVisible();
  await expectNoAxeViolations(page);

  const firstOther = sheet.getByRole('list', { name: 'Other coffees' }).getByRole('button').first();
  const rowText = await firstOther.innerText();
  const chosen = NAMES.find((n) => n !== planned && rowText.includes(n)) ?? '';
  expect(chosen, 'the first other coffee is one of the fixture bags').toBeTruthy();
  await firstOther.click();

  await expect(
    sheet.getByRole('heading', { name: `${chosen} it is. Why the change?` }),
  ).toBeVisible();
  await sheet.getByRole('radio', { name: 'No time' }).click();
  await expectNoAxeViolations(page);
  await sheet.getByRole('button', { name: `Swap to ${chosen}` }).click();
  await expect(sheet).toBeHidden();

  // Today shows the chosen bag.
  await expect(todayCard(page, chosen)).toBeVisible();
  await expect(todayCard(page, planned)).toHaveCount(0);
  await expect(page.getByText(/^Tomorrow:/)).toBeVisible();
  await expectNoAxeViolations(page);

  // The slot is locked, and the swap is logged with its reason.
  const rows = await readTable<Assignment>(page, 'assignments');
  const monday = rows.find((a) => a.date === MONDAY && a.slot === 0);
  expect(monday?.locked).toBe(true);
  expect(bags6.find((b) => b.id === monday?.bagId)?.name).toBe(chosen);
  const log = await readTable<LogEntry>(page, 'log');
  expect(log.filter((e) => e.type === 'swapped')).toEqual([
    expect.objectContaining({ date: MONDAY, slot: 0, reason: 'no_time' }),
  ]);

  // Tomorrow's plan is still valid: a cup is planned with a bag that has doses left.
  await expect
    .poll(async () =>
      (await readTable<Assignment>(page, 'assignments')).some((a) => a.date === TUESDAY),
    )
    .toBe(true);
  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name: 'Schedule' })
    .click();
  await expect(page.getByRole('heading', { level: 1, name: 'Schedule' })).toBeVisible();
  await expect(page.getByRole('button', { name: `Keep ${chosen} for Monday` })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  const tuesday = page.getByRole('group', { name: 'Tuesday 15 Dec' });
  await expect(tuesday.getByRole('button', { name: /^Keep .+ for Tuesday$/ })).toBeVisible();
  await expect(tuesday.getByText(/No coffee left|No brew method fits/i)).toHaveCount(0);
  await expectNoAxeViolations(page);
});

test('stale warning: a bag with too many doses before its window closes is flagged on Today and on its Schedule row', async ({
  page,
}) => {
  const data = rotation6Seed();
  // Old Estate Washed is 36 days old and fades out at day 45; give it 500 g (33 doses).
  const stale = { ...bags6[5]!, gramsTotal: 500 };
  data.bags = data.bags.map((b) => (b.id === stale.id ? stale : b));
  await seed(page, data);

  await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
  await expect(
    page.getByText(
      new RegExp(
        `^(Warning: )?${stale.name} will pass its best with about \\d+ doses still in the bag\\.$`,
      ),
    ),
  ).toBeVisible();
  await expectNoAxeViolations(page);

  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name: 'Schedule' })
    .click();
  await expect(page.getByRole('heading', { level: 1, name: 'Schedule' })).toBeVisible();
  const row = page.getByRole('link', { name: new RegExp(stale.name) });
  await expect(
    row.getByText(/\d+ doses may pass their best before you get to them\./),
  ).toBeVisible();
  await expectNoAxeViolations(page);
});

test('day change: past midnight with the app open and visible, Today shows the new day without a reload', async ({
  page,
}) => {
  await seed(page, rotation6Seed());
  await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
  await expect(page.getByText(/^Monday,? 14 Dec$/)).toBeVisible();
  await firstPickName(page, NAMES);
  // A marker that a reload would wipe.
  await page.evaluate(() => {
    (window as { brewdayNoReload?: boolean }).brewdayNoReload = true;
  });

  // From 07:00 to just past midnight, with the page visible throughout.
  await page.clock.fastForward('17:00:30');

  await expect(page.getByText(/^Tuesday,? 15 Dec$/)).toBeVisible();
  await expect
    .poll(
      async () =>
        (await readTable<Assignment>(page, 'assignments')).find(
          (a) => a.date === TUESDAY && a.slot === 0,
        )?.bagId,
    )
    .toBeTruthy();
  const rows = await readTable<Assignment>(page, 'assignments');
  const tuesdayBag = bags6.find(
    (b) => b.id === rows.find((a) => a.date === TUESDAY && a.slot === 0)?.bagId,
  );
  await expect(todayCard(page, tuesdayBag?.name ?? '')).toBeVisible();
  await expect(
    todayCard(page, tuesdayBag?.name ?? '').getByRole('button', { name: 'Brewed it' }),
  ).toBeVisible();
  expect(await page.evaluate(() => (window as { brewdayNoReload?: boolean }).brewdayNoReload)).toBe(
    true,
  );
  await expectNoAxeViolations(page);
});
