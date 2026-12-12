import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test('app loads with tokens applied and no axe violations', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: 'Brewday' })).toBeVisible();

  // Tokens applied: the page background is the green bean light --bg (#F4F1E8).
  const bg = await page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);
  expect(bg).toBe('rgb(244, 241, 232)');

  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
});

test('manifest is linked and names the app Brewday', async ({ page, request }) => {
  await page.goto('/');
  const href = await page.locator('link[rel="manifest"]').getAttribute('href');
  expect(href).toBeTruthy();
  const manifest = (await (await request.get(href ?? '')).json()) as {
    name: string;
    short_name: string;
  };
  expect(manifest.name).toBe('Brewday');
  expect(manifest.short_name).toBe('Brewday');
});
