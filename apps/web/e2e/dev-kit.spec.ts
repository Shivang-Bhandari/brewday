import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

/*
 * Axe on /dev/kit (wave 1 brief 4.6 and 4.7) in all six theme combinations, plus with
 * the sheet and the confirmation dialog open.
 *
 * /dev/kit exists only in development builds. The Playwright web server runs a production
 * build, so run this file with the kit built in:
 *   VITE_DEV_KIT=true pnpm test:e2e
 * (Playwright passes the environment to its web server command.) Without it, these tests skip.
 */
// The app's tsconfig has no Node types, so read the environment through globalThis.
const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env;
test.skip(env?.VITE_DEV_KIT !== 'true', 'Build with VITE_DEV_KIT=true to include /dev/kit');

test.use({ reducedMotion: 'reduce' });

const combos = [
  ['green-bean', 'light'],
  ['green-bean', 'dark'],
  ['guava-plum', 'light'],
  ['guava-plum', 'dark'],
  ['mono', 'light'],
  ['mono', 'dark'],
] as const;

for (const [theme, mode] of combos) {
  test(`/dev/kit has no axe violations in ${theme} ${mode}`, async ({ page }) => {
    await page.goto(`/dev/kit?theme=${theme}&mode=${mode}`);
    await expect(page.getByRole('heading', { level: 1, name: 'UI kit' })).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme);

    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations).toEqual([]);
  });
}

test('the sheet and the confirmation dialog have no axe violations when open', async ({ page }) => {
  await page.goto('/dev/kit?theme=green-bean&mode=light');
  await page.getByRole('button', { name: 'Open sheet' }).click();
  await expect(page.getByRole('dialog', { name: "Swap today's coffee" })).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: 'Confirm dialog' }).click();
  await expect(page.getByRole('alertdialog', { name: 'Replan the week?' })).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});
