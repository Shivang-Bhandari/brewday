import { expect, test } from '@playwright/test';

import { expectNoAxeViolations, rotation6Seed, seed } from './support/brewday';

/*
 * The Kaapi passport. Written but not run where it was built: Playwright browsers could
 * not be used in that environment.
 */
test.use({ reducedMotion: 'reduce' });

test('add an Indian coffee and see it wait for its stamp, with no axe violations', async ({
  page,
}) => {
  await seed(page, { ...rotation6Seed(), bags: [] }, '/stock');
  await page.getByRole('button', { name: 'Add a coffee' }).first().click();
  const sheet = page.getByRole('dialog', { name: 'Add a coffee' });
  await sheet.getByLabel('Name').fill('Attikan Estate');
  await expect(sheet.getByLabel('Where it was grown')).toHaveValue('biligiris');
  await expectNoAxeViolations(page);
  await sheet.getByRole('button', { name: 'Save coffee' }).click();
  await expect(sheet).toBeHidden();

  await page.getByRole('link', { name: /Kaapi passport/ }).click();
  await expect(page.getByText('These are sample coffees.')).toBeVisible();
  await expectNoAxeViolations(page);
  await page.getByRole('button', { name: 'Show my passport' }).click();
  await expect(page.getByText('0 of 14 regions brewed.')).toBeVisible();
  await expect(page.getByText(/Attikan Estate is on your shelf/)).toBeVisible();
  await expectNoAxeViolations(page);

  // No sideways scrolling at 320 px (WCAG 1.4.10).
  await page.setViewportSize({ width: 320, height: 640 });
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});
