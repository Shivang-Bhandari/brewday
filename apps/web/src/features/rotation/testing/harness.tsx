/*
 * Test harness for the rotation feature: the real data layer and the real core on a fresh
 * fake-indexeddb database, with a fixed clock, rendered inside a memory router.
 * Used only by tests.
 */
import { cleanup, configure, render } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, vi } from 'vitest';

import { core } from '../../../core';
import { createDataCommands } from '../../../data/commands';
import type { BrewdayDB } from '../../../data/db';
import { createDataHooks } from '../../../data/hooks';
import { createPlannerService } from '../../../data/planner';
import { makeTestDb, steppingClock, TEST_NOW } from '../../../data/testing/testDb';
import type { DataCommands, PlannerService } from '../../../contracts';
import { RotationDepsContext, type RotationDeps } from '../hooks/deps';
import { routes } from '../index';
import { PlanScreen } from '../screens/PlanScreen';

// These tests run the real planner on IndexedDB; give them room on a busy machine.
configure({ asyncUtilTimeout: 4000 });
vi.setConfig({ testTimeout: 20_000 });

const open: BrewdayDB[] = [];

afterEach(async () => {
  cleanup();
  for (const db of open.splice(0)) {
    db.close();
    await db.delete();
  }
});

// Browser APIs jsdom lacks that Radix and dnd-kit call.
class NoopResizeObserver {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}
window.ResizeObserver ??= NoopResizeObserver as unknown as typeof ResizeObserver;
Element.prototype.scrollIntoView ??= function scrollIntoView() {};
Element.prototype.hasPointerCapture ??= () => false;
Element.prototype.setPointerCapture ??= () => {};
Element.prototype.releasePointerCapture ??= () => {};

export interface Harness {
  db: BrewdayDB;
  commands: DataCommands;
  planner: PlannerService;
  deps: RotationDeps;
}

/** A fresh database (seeded with settings and two methods) and the data layer over it. */
export function makeHarness(now: Date = TEST_NOW): Harness {
  const db = makeTestDb();
  open.push(db);
  const clock = () => now;
  const planner = createPlannerService(core, db, { now: clock, debounceMs: 0 });
  const hooks = createDataHooks({ db, core, now: clock });
  const commands = createDataCommands({
    db,
    core,
    planner,
    now: steppingClock(now),
    onReplanError: () => {},
  });
  return { db, commands, planner, deps: { hooks, commands, now: clock } };
}

/** Renders the feature's routes at /plan, plus a stand-in bag page at /stock/:bagId. */
export function renderPlan(deps: RotationDeps, path = '/plan') {
  const router = createMemoryRouter(
    [
      // The feature's route, with the screen rendered directly instead of loaded lazily,
      // so the first render can be checked synchronously.
      ...routes.map((route) => ({ ...route, element: <PlanScreen /> })),
      { path: 'stock/:bagId', element: <p>Bag page</p> },
      { path: 'stock', element: <p>Beans page</p> },
    ],
    { initialEntries: [path] },
  );
  const view = render(
    <RotationDepsContext.Provider value={deps}>
      <RouterProvider router={router} />
    </RotationDepsContext.Provider>,
  );
  return { router, ...view };
}
