/*
 * Shared helpers for the wave 3 end-to-end tests (wave 3 brief section 4). Not a spec
 * file, so Playwright does not run it on its own.
 */
import AxeBuilder from '@axe-core/playwright';
import { expect, type Locator, type Page } from '@playwright/test';

import type { Assignment, Bag, BrewMethod, DayPlan, LogEntry, Settings } from '../../src/contracts';
import { bags6, dayPlans6, methods6, settings6 } from '../../src/fixtures';

/** Monday 14 December 2026, 07:00 in Asia/Kolkata: the fixtures' "today". */
export const MONDAY_7AM_IST = new Date('2026-12-14T07:00:00+05:30');
export const MONDAY = '2026-12-14';
export const TUESDAY = '2026-12-15';
export const THURSDAY = '2026-12-17';

/**
 * Fixes the page's clock at Monday 07:00 IST. Time then runs on from there, so timers,
 * debounces and live queries behave as usual. Call before the first navigation.
 */
export async function fixClock(page: Page, time: Date = MONDAY_7AM_IST): Promise<void> {
  await page.clock.install({ time });
}

/** Zero axe violations on what the page shows now. */
export async function expectNoAxeViolations(page: Page): Promise<void> {
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
}

/** What seed() writes. Settings and methods replace the first-open defaults. */
export interface SeedData {
  settings: Settings;
  methods: BrewMethod[];
  bags: Bag[];
  dayPlans?: DayPlan[];
  log?: LogEntry[];
  assignments?: Assignment[];
}

/** The rotation6 fixture: six bags, two methods, a week with a heavy Thursday. */
export function rotation6Seed(): SeedData {
  return {
    settings: settings6,
    methods: [...methods6],
    bags: [...bags6],
    dayPlans: [...dayPlans6],
  };
}

/**
 * Opens the app once so it creates its database, writes `data` into it (as the app
 * would have stored it), then opens `path` so the app starts on that data and plans.
 */
export async function seed(page: Page, data: SeedData, path = '/'): Promise<void> {
  await page.goto('/');
  // The app writes default settings on first open; wait until the guard has read them.
  await page.waitForURL(/\/onboarding/);
  await page.evaluate(
    (rows) =>
      new Promise<void>((resolve, reject) => {
        const req = indexedDB.open('brewday');
        req.onerror = () => reject(req.error);
        req.onsuccess = () => {
          const db = req.result;
          const names = [
            'settings',
            'methods',
            'bags',
            'dayPlans',
            'log',
            'assignments',
            'planMeta',
          ];
          const tx = db.transaction(names, 'readwrite');
          for (const name of names) tx.objectStore(name).clear();
          const put = (name: string, list: readonly unknown[] | undefined) => {
            for (const row of list ?? []) tx.objectStore(name).put(row);
          };
          put('settings', [rows.settings]);
          put('methods', rows.methods);
          put('bags', rows.bags);
          put('dayPlans', rows.dayPlans);
          put('log', rows.log);
          put('assignments', rows.assignments);
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
      }),
    data,
  );
  await page.goto(path);
}

/** Reads one table straight from the app's database. */
export function readTable<T>(page: Page, table: string): Promise<T[]> {
  return page.evaluate(
    (name) =>
      new Promise<T[]>((resolve, reject) => {
        const req = indexedDB.open('brewday');
        req.onerror = () => reject(req.error);
        req.onsuccess = () => {
          const db = req.result;
          const all = db.transaction(name, 'readonly').objectStore(name).getAll();
          all.onsuccess = () => {
            db.close();
            resolve(all.result as T[]);
          };
          all.onerror = () => reject(all.error);
        };
      }),
    table,
  );
}

/** Today's cup cards: each is a region named by its coffee, with Brewed it or Brewed. */
export function todayCard(page: Page, coffee: string): Locator {
  return page.getByRole('main').getByRole('region', { name: coffee });
}

/** The name of the coffee on Today's first card, from the fixture's names. */
export async function firstPickName(page: Page, names: readonly string[]): Promise<string> {
  const card = page.getByRole('main').getByRole('region').first();
  await expect(card).toBeVisible();
  const text = await card.innerText();
  const name = names.find((n) => text.includes(n));
  expect(name, `one of ${names.join(', ')} on the first card`).toBeTruthy();
  return name ?? '';
}

/** "235 g left, 15 doses" on a card, as grams. */
export async function gramsLeftOn(card: Locator): Promise<number> {
  const line = card.getByText(/\d+ g left, \d+ doses?/);
  await expect(line).toBeVisible();
  const match = /(\d+) g left/.exec(await line.innerText());
  return Number(match?.[1]);
}

/** Moves focus with Tab only until `target` (or something inside it) has focus. */
export async function tabTo(page: Page, target: Locator, maxPresses = 80): Promise<void> {
  await expect(target).toBeVisible();
  for (let i = 0; i < maxPresses; i++) {
    const focused = await target.evaluate(
      (el) => el === document.activeElement || el.contains(document.activeElement),
    );
    if (focused) return;
    await page.keyboard.press('Tab');
  }
  throw new Error(`Tab never reached ${target.toString()}`);
}

/** Tabs into a radio group, then uses the arrow keys until `option` is checked. */
export async function chooseRadioByKeyboard(page: Page, group: Locator, option: Locator) {
  await tabTo(page, group);
  for (let i = 0; i < 10; i++) {
    if ((await option.getAttribute('aria-checked')) === 'true' || (await option.isChecked()))
      return;
    await page.keyboard.press('ArrowDown');
  }
  throw new Error(`Arrow keys never checked ${option.toString()}`);
}

interface NodeFs {
  readFileSync(path: string, encoding: 'utf8'): string;
  writeFileSync(path: string, data: string): void;
}

/**
 * Node's fs, for the two tests that read or change files. The app's tsconfig has no
 * Node types (it is a browser app), so it is reached through process.getBuiltinModule.
 */
export function nodeFs(): NodeFs {
  const proc = (globalThis as { process?: { getBuiltinModule?: (id: string) => unknown } }).process;
  const fs = proc?.getBuiltinModule?.('node:fs');
  if (!fs) throw new Error('These tests need Node 22.3 or newer (process.getBuiltinModule)');
  return fs as NodeFs;
}
