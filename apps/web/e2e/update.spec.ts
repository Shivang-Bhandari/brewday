import { expect, test } from '@playwright/test';

import { expectNoAxeViolations, fixClock, nodeFs, rotation6Seed, seed } from './support/brewday';

/*
 * Wave 3 brief section 4, "Update prompt": serve a new build while the old one is open;
 * the banner appears and Reload brings the new version.
 *
 * A "new build" here is the built dist/ with a changed sw.js and index.html: sw.js gets a
 * new revision for index.html, and index.html a build marker. `vite preview` reads files
 * from disk on each request, so the open app sees them on its next update check. The
 * files are restored afterwards. This file runs in its own projects, after every other
 * test, one browser at a time (see playwright.config.ts).
 */
test.use({ reducedMotion: 'reduce' });

const DIST = new URL('../dist/', import.meta.url).pathname;
const MARKER = '<meta name="brewday-build" content="next" />';

test('update prompt: a new version shows the banner, and Reload brings it in', async ({ page }) => {
  const fs = nodeFs();
  const swPath = `${DIST}sw.js`;
  const htmlPath = `${DIST}index.html`;
  const oldSw = fs.readFileSync(swPath, 'utf8');
  const oldHtml = fs.readFileSync(htmlPath, 'utf8');

  try {
    await fixClock(page);
    await seed(page, rotation6Seed());
    await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
    // Make sure the current version controls the page (the first load only installs it).
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    await page.reload();
    await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
    expect(await page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true);
    await expect(page.getByRole('button', { name: 'Reload' })).toHaveCount(0);
    await expect(page.locator('meta[name="brewday-build"]')).toHaveCount(0);

    // Deploy the "new build".
    const newSw = oldSw.replace(
      /(\{url:"index\.html",revision:")[^"]+(")/,
      `$1next-${Date.now()}$2`,
    );
    expect(newSw, 'sw.js lists index.html with a revision').not.toBe(oldSw);
    fs.writeFileSync(htmlPath, oldHtml.replace('</head>', `${MARKER}</head>`));
    fs.writeFileSync(swPath, newSw);

    // An open app checks for a new version when it becomes visible again; ask directly.
    await page.evaluate(async () => {
      const registration = await navigator.serviceWorker.getRegistration();
      await registration?.update();
    });

    const banner = page.getByRole('complementary', { name: 'App update' });
    await expect(banner.getByText('A new version is ready')).toBeVisible({ timeout: 15_000 });
    await expectNoAxeViolations(page);

    await Promise.all([
      page.waitForEvent('load'),
      banner.getByRole('button', { name: 'Reload' }).click(),
    ]);
    await expect(page.locator('meta[name="brewday-build"]')).toHaveAttribute('content', 'next');
    await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
    await expect(page.getByRole('complementary', { name: 'App update' })).toHaveCount(0);
  } finally {
    fs.writeFileSync(swPath, oldSw);
    fs.writeFileSync(htmlPath, oldHtml);
  }
});
