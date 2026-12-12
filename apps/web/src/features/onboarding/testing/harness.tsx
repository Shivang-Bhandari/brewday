/**
 * Test harness for the first-time flow: a fresh fake-indexeddb database with the real
 * data layer and the real core, a fixed clock, an in-memory session storage, and a
 * stand-in for the app shell's onboarding guard (features may not import the app).
 */
import { act, fireEvent, render, screen } from '@testing-library/react';
import { createMemoryRouter, Navigate, Outlet, RouterProvider, useLocation } from 'react-router';

import type { DataCommands, DataHooks, PlannerService } from '../../../contracts';
import { core } from '../../../core';
import { createDataCommands } from '../../../data/commands';
import type { BrewdayDB } from '../../../data/db';
import { createDataHooks } from '../../../data/hooks';
import { createPlannerService } from '../../../data/planner';
import { makeTestDb, TEST_NOW } from '../../../data/testing/testDb';
import { routes } from '../index';
import { OnboardingDepsProvider, type OnboardingDeps } from '../hooks/deps';
import type { FlowStorage } from '../hooks/flowState';

class NoopResizeObserver {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

/** Browser APIs jsdom lacks that Radix and dnd-kit call. */
export function installDomPolyfills(): void {
  window.ResizeObserver ??= NoopResizeObserver as unknown as typeof ResizeObserver;
  Element.prototype.scrollIntoView ??= function scrollIntoView() {};
  Element.prototype.hasPointerCapture ??= () => false;
  Element.prototype.setPointerCapture ??= () => {};
  Element.prototype.releasePointerCapture ??= () => {};
}

export class MemoryStorage implements FlowStorage {
  private readonly items = new Map<string, string>();
  getItem(key: string): string | null {
    return this.items.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.items.set(key, value);
  }
  removeItem(key: string): void {
    this.items.delete(key);
  }
}

export interface TestEnv {
  db: BrewdayDB;
  hooks: DataHooks;
  commands: DataCommands;
  planner: PlannerService;
  storage: MemoryStorage;
  deps: OnboardingDeps;
}

export function makeEnv(
  options: {
    now?: Date;
    commands?: (real: DataCommands) => OnboardingDeps['commands'];
    hooks?: (real: DataHooks) => OnboardingDeps['hooks'];
    isIosBrowser?: boolean;
  } = {},
): TestEnv {
  const now = options.now ?? TEST_NOW;
  const clock = () => new Date(now);
  const db = makeTestDb();
  const hooks = createDataHooks({ db, core, now: clock });
  // A long debounce: only the flow's own replan('manual') writes the plan.
  const planner = createPlannerService(core, db, { now: clock, debounceMs: 60_000 });
  const commands = createDataCommands({ db, core, planner, now: clock, onReplanError: () => {} });
  const storage = new MemoryStorage();
  const deps: OnboardingDeps = {
    hooks: options.hooks ? options.hooks(hooks) : hooks,
    commands: options.commands ? options.commands(commands) : commands,
    planner,
    now: clock,
    storage,
    isIosBrowser: () => options.isIosBrowser ?? false,
  };
  return { db, hooks, commands, planner, storage, deps };
}

export async function closeEnv(env: TestEnv): Promise<void> {
  env.db.close();
  await env.db.delete();
}

/** The app shell's guard, as in apps/web/src/app/guard.ts. */
function GuardShell({ useSettings }: { useSettings: DataHooks['useSettings'] }) {
  const settings = useSettings();
  const { pathname } = useLocation();
  if (settings === undefined) return <p>Opening Brewday</p>;
  const onOnboarding = pathname === '/onboarding' || pathname.startsWith('/onboarding/');
  if (!settings.onboardingDone && !onOnboarding) return <Navigate to="/onboarding" replace />;
  if (settings.onboardingDone && onOnboarding) return <Navigate to="/" replace />;
  return (
    <main>
      <Outlet />
    </main>
  );
}

export function renderFlow(env: TestEnv, path = '/onboarding') {
  const router = createMemoryRouter(
    [
      {
        path: '/',
        element: <GuardShell useSettings={env.hooks.useSettings} />,
        children: [...routes, { index: true, element: <h1>Today</h1> }],
      },
    ],
    { initialEntries: [path] },
  );
  const view = render(
    <OnboardingDepsProvider deps={env.deps}>
      <RouterProvider router={router} />
    </OnboardingDepsProvider>,
  );
  return { router, ...view };
}

export function heading1(name: string) {
  return screen.findByRole('heading', { level: 1, name }, { timeout: 4000 });
}

/** Waits for the control (data may still be loading), then clicks it. */
export async function click(
  name: string | RegExp,
  role: 'button' | 'radio' | 'switch' = 'button',
): Promise<void> {
  fireEvent.click(await screen.findByRole(role, { name }, { timeout: 4000 }));
}

/** jsdom has no layout. Stack the rows 56 px apart so dnd-kit's keyboard moves can measure them. */
export function stackRows(): void {
  const rows = screen.getAllByRole('listitem');
  rows.forEach((row) => {
    row.getBoundingClientRect = () => {
      const index = screen.getAllByRole('listitem').indexOf(row);
      const top = index * 56;
      return {
        x: 0,
        y: top,
        top,
        left: 0,
        right: 320,
        bottom: top + 56,
        width: 320,
        height: 56,
        toJSON() {},
      };
    };
  });
}

/** Sends a key and lets dnd-kit's measuring (effects and animation frames) settle. */
export async function press(target: Element | Document, code: string, key: string) {
  await act(async () => {
    fireEvent.keyDown(target, { code, key });
    await new Promise((resolve) => setTimeout(resolve, 30));
  });
}

/** Every button, field, radio and switch on screen has an accessible name. */
export function unnamedControls(): string[] {
  const controls = [
    ...screen.queryAllByRole('button'),
    ...screen.queryAllByRole('textbox'),
    ...screen.queryAllByRole('radio'),
    ...screen.queryAllByRole('switch'),
    ...screen.queryAllByRole('spinbutton'),
  ];
  return controls
    .filter((el) => {
      const labelledBy = el.getAttribute('aria-labelledby');
      const labels = (el as HTMLInputElement).labels;
      return !(
        el.getAttribute('aria-label')?.trim() ||
        (labelledBy && document.getElementById(labelledBy)?.textContent?.trim()) ||
        (labels && labels.length > 0) ||
        el.textContent?.trim()
      );
    })
    .map((el) => el.outerHTML.slice(0, 120));
}
