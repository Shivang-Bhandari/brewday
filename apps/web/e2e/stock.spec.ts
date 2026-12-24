import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/*
 * Beans (wave 2, package 8). Written in wave 2 but not run there: Playwright browsers
 * could not be downloaded in that environment.
 */
test.use({ reducedMotion: 'reduce' });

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

async function expectNoAxeViolations(page: Page) {
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
}

test('add a coffee, open it, and every state has no axe violations', async ({ page }) => {
  await skipOnboarding(page);
  await page.goto('/stock');
  await expect(page.getByRole('heading', { level: 1, name: 'Beans' })).toBeVisible();
  await expect(page.getByText('No coffees yet. Add the bags you have at home.')).toBeVisible();
  await expectNoAxeViolations(page);

  await page.getByRole('button', { name: 'Add a coffee' }).first().click();
  const sheet = page.getByRole('dialog', { name: 'Add a coffee' });
  await expect(sheet).toBeVisible();
  await expectNoAxeViolations(page);
  await sheet.getByLabel('Name').fill('Kenya AA');
  await sheet.getByRole('button', { name: 'Pick a rough age instead' }).click();
  await sheet.getByRole('radio', { name: 'Two weeks' }).click();
  await sheet.getByRole('button', { name: 'Save coffee' }).click();
  await expect(sheet).toBeHidden();

  const row = page
    .getByRole('list', { name: 'In rotation and resting' })
    .getByRole('link', { name: /Kenya AA/ });
  await expect(row).toContainText('16 doses left');
  await expectNoAxeViolations(page);

  await row.click();
  await expect(page.getByRole('heading', { level: 1, name: 'Kenya AA' })).toBeVisible();
  await expectNoAxeViolations(page);

  await page.getByRole('button', { name: 'Finish bag' }).click();
  await expect(page.getByRole('alertdialog', { name: 'Finish Kenya AA?' })).toBeVisible();
  await expectNoAxeViolations(page);
  await page.getByRole('alertdialog').getByRole('button', { name: 'Finish bag' }).click();
  await expect(page.getByText(/Finished on/)).toBeVisible();
  await expectNoAxeViolations(page);
});
