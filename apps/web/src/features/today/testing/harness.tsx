/*
 * Test harness for the Today screen: a fresh fake-indexeddb database per test, the real
 * data layer and the real core, a fixed "today" (Monday 14 December 2026), and the screen
 * rendered inside a memory router with stub Beans and Schedule pages.
 */
import { ToastProvider } from '@brewday/ui/components/toast';
import { render } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';

import type { DataCommands, DataHooks, PlannerService } from '../../../contracts';
import { core } from '../../../core';
import { createDataCommands } from '../../../data/commands';
import type { BrewdayDB } from '../../../data/db';
import { createDataHooks } from '../../../data/hooks';
import { createPlannerService } from '../../../data/planner';
import { makeTestDb, steppingClock, TEST_NOW } from '../../../data/testing/testDb';
import { TodayDepsContext, type TodayDeps } from '../hooks/deps';
import { routes } from '../index';

export const TODAY = '2026-12-14';
export const TOMORROW = '2026-12-15';

export interface Harness {
  db: BrewdayDB;
  hooks: DataHooks;
  cmd: DataCommands;
  planner: PlannerService;
  deps: TodayDeps;
  dispose: () => Promise<void>;
}

export function makeHarness(): Harness {
  const db = makeTestDb();
  const now = () => TEST_NOW;
  const hooks = createDataHooks({ db, core, now });
  const planner = createPlannerService(core, db, { now, debounceMs: 0 });
  const cmd = createDataCommands({
    db,
    core,
    planner,
    now: steppingClock(),
    onReplanError: () => {},
  });
  return {
    db,
    hooks,
    cmd,
    planner,
    deps: { hooks, commands: cmd, now },
    dispose: async () => {
      db.close();
      await db.delete();
    },
  };
}

export function renderToday(deps: TodayDeps) {
  const router = createMemoryRouter(
    [
      { path: '/', children: routes },
      { path: '/stock', element: <h1>Beans page</h1> },
      { path: '/plan', element: <h1>Schedule page</h1> },
    ],
    { initialEntries: ['/'] },
  );
  const result = render(
    <TodayDepsContext.Provider value={deps}>
      <ToastProvider>
        <RouterProvider router={router} />
      </ToastProvider>
    </TodayDepsContext.Provider>,
  );
  return { ...result, router };
}
