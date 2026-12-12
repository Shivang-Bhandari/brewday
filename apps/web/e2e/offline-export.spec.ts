import { expect, test } from '@playwright/test';

import { bags6 } from '../src/fixtures';
import {
  expectNoAxeViolations,
  firstPickName,
  fixClock,
  nodeFs,
  rotation6Seed,
  seed,
  todayCard,
} from './support/brewday';

/*
 * Wave 3 brief section 4: "Offline" (load once, go offline, reload; the app opens and
 * works fully) and "Export" (Settings, Export my data: a JSON file with every table).
 */
test.use({ reducedMotion: 'reduce' });

const NAMES = bags6.map((b) => b.name);

test.beforeEach(async ({ page }) => {
  await fixClock(page);
});

test('offline: after one load the app opens and works with no network', async ({
  page,
  context,
}) => {
  await seed(page, rotation6Seed());
  await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
  // The service worker has installed and precached the app shell and every chunk.
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });

  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
  expect(await page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true);
  await expectNoAxeViolations(page);

  // Works fully: brew today's cup, then open every tab (Schedule loads a lazy chunk).
  const name = await firstPickName(page, NAMES);
  await todayCard(page, name).getByRole('button', { name: 'Brewed it' }).click();
  await expect(todayCard(page, name).getByText('Brewed', { exact: true })).toBeVisible();
  const nav = page.getByRole('navigation', { name: 'Main' });
  for (const [tab, heading] of [
    ['Schedule', 'Schedule'],
    ['Beans', 'Beans'],
    ['Settings', 'Settings'],
    ['Today', 'Today'],
  ] as const) {
    await nav.getByRole('link', { name: tab }).click();
    await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
  }

  // A deep link opens offline too (the service worker answers with index.html).
  await page.goto('/plan');
  await expect(page.getByRole('heading', { level: 1, name: 'Schedule' })).toBeVisible();
  await context.setOffline(false);
});

test('export: Settings, Export my data downloads a JSON file with every table', async ({
  page,
}) => {
  await seed(page, rotation6Seed(), '/settings');
  await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible();
  await expectNoAxeViolations(page);

  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export my data' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/\.json$/);
  const path = await file.path();
  const json = JSON.parse(nodeFs().readFileSync(path, 'utf8')) as {
    tables: Record<string, unknown[]>;
  };
  expect(Object.keys(json.tables).sort()).toEqual(
    ['assignments', 'bags', 'dayPlans', 'log', 'methods', 'planMeta', 'settings'].sort(),
  );
  expect(json.tables.bags).toHaveLength(bags6.length);
  expect(json.tables.settings).toHaveLength(1);
});
