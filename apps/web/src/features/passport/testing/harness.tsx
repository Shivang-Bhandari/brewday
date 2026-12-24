/*
 * Test-only helpers: the real data layer and core on a fresh fake-indexeddb database, with
 * a fixed start time. Imported only by *.test.tsx files.
 */
import { render } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';

import { core } from '../../../core';
import { createDataCommands } from '../../../data/commands';
import { createDataHooks } from '../../../data/hooks';
import { createPlannerService } from '../../../data/planner';
import { makeTestDb } from '../../../data/testing/testDb';
import { PassportDepsContext, type PassportDeps } from '../hooks/deps';
import { routes } from '../index';

/** Monday 14 December 2026, 07:30 local time. */
export const START = new Date(2026, 11, 14, 7, 30, 0, 0);

export function makeHarness() {
  // Moves on one second per reading, so log entries keep the order they were written in.
  let current = START.getTime();
  const now = () => {
    const d = new Date(current);
    current += 1000;
    return d;
  };
  const db = makeTestDb({ now });
  const planner = createPlannerService(core, db, { now, debounceMs: 0 });
  const hooks = createDataHooks({ db, core, now });
  const commands = createDataCommands({ db, core, planner, now, onReplanError: () => {} });
  const deps: PassportDeps = {
    useBags: hooks.useBags,
    useLog: hooks.useLog,
    useDayPlans: hooks.useDayPlans,
    updateBag: commands.updateBag,
    now,
  };
  return { db, commands, deps };
}

export type Harness = ReturnType<typeof makeHarness>;

export function renderPassport(h: Harness, path = '/passport') {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  const utils = render(
    <PassportDepsContext.Provider value={h.deps}>
      <RouterProvider router={router} />
    </PassportDepsContext.Provider>,
  );
  return { router, ...utils };
}
