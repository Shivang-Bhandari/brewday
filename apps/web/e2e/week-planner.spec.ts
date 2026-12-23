import { expect, test } from '@playwright/test';

import { bags6, methods6 } from '../src/fixtures';
import { expectNoAxeViolations, fixClock, rotation6Seed, seed, THURSDAY } from './support/brewday';

/*
 * Wave 3 brief section 4, "Week planner": set Thursday to 5 and important, and Thursday's
 * bag becomes the top-ranked bag that fits Thursday's brew time (owner decision 8: a heavy
 * day always gets the best bag).
 */
test.use({ reducedMotion: 'reduce' });

test('week planner: Thursday set to 5 and important gets the top-ranked fitting bag', async ({
  page,
}) => {
  await fixClock(page);
  const data = rotation6Seed();
  // Start from an ordinary Thursday (the fixture's Thursday is already heavy).
  data.dayPlans = data.dayPlans?.map((d) =>
    d.date === THURSDAY ? { ...d, busyness: 3, important: false } : d,
  );
  const thursdayMinutes = data.dayPlans?.find((d) => d.date === THURSDAY)?.brewMinutes ?? 0;
  const fits = (methodIds: readonly string[]) =>
    (methodIds.length === 0 ? methods6 : methods6.filter((m) => methodIds.includes(m.id))).some(
      (m) => m.minutes <= thursdayMinutes,
    );
  const best = [...bags6]
    .filter((b) => b.status === 'in_rotation' && fits(b.methodIds))
    .sort((a, b) => a.rank - b.rank)[0];
  expect(best).toBeDefined();

  await seed(page, data, '/plan');
  await expect(page.getByRole('heading', { level: 1, name: 'Schedule' })).toBeVisible();
  const thursday = page.getByRole('group', { name: 'Thursday 17 Dec' });
  await expect(thursday.getByRole('button', { name: /^Keep .+ for Thursday$/ })).toBeVisible();
  const before = await thursday
    .getByRole('button', { name: /^Keep .+ for Thursday$/ })
    .getAttribute('aria-label');
  await expectNoAxeViolations(page);

  await thursday.getByRole('button', { name: 'Change Thursday' }).click();
  await expectNoAxeViolations(page);
  await thursday.getByRole('radio', { name: '5, very heavy' }).click();
  await thursday.getByRole('switch', { name: 'Important day' }).click();
  await expect(thursday.getByRole('switch', { name: 'Important day' })).toBeChecked();
  await expect(thursday.getByText('Set by you')).toBeVisible();

  const keep = thursday.getByRole('button', { name: `Keep ${best?.name} for Thursday` });
  await expect(keep).toBeVisible();
  await expect(thursday.getByText(/^Thursday looks heavy/)).toBeVisible();
  expect(before, 'the bag on Thursday changed').not.toBe(`Keep ${best?.name} for Thursday`);
  await expectNoAxeViolations(page);
});
