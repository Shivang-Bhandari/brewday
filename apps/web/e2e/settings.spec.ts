import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/*
 * Settings (wave 2, package 8). Written in wave 2 but not run there: Playwright browsers
 * could not be downloaded in that environment.
 */
test.use({ reducedMotion: 'reduce' });

/* Same helper as in stock.spec.ts; a spec file may not import another spec file. */
/** Marks onboarding done in the app's own database, so the guard lets /stock through. */
async function skipOnboarding(page: Page): Promise<void> {
  await page.goto('/');
  // The seed writes settings on first open; wait until the guard has read them.
  await page.waitForURL(/\/onboarding/);
  await page.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        const req = indexedDB.open('brewday');
        req.onerror = () => reject(req.error);
        req.onsuccess = () => {
          const db = req.result;
          const tx = db.transaction('settings', 'readwrite');
          const store = tx.objectStore('settings');
          const all = store.getAll();
          all.onsuccess = () => {
            for (const row of all.result as { onboardingDone: boolean }[]) {
              store.put({ ...row, onboardingDone: true });
            }
          };
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
      }),
  );
}

test('settings has no axe violations and exports a dated JSON file', async ({ page }) => {
  await skipOnboarding(page);
  await page.goto('/settings');
  await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible();
  await expect(page.getByRole('slider', { name: 'Variety' })).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export my data' }).click();
  expect((await download).suggestedFilename()).toMatch(/^coffee-export-\d{4}-\d{2}-\d{2}\.json$/);

  await page.getByRole('button', { name: 'Add a method' }).click();
  await expect(page.getByRole('dialog', { name: 'Add a method' })).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});
