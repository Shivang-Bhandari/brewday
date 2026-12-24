/*
 * Test-only helpers: the real data layer and the real core on a fresh fake-indexeddb
 * database, with a clock the test can move. Imported only by *.test.tsx files.
 */
import { render } from '@testing-library/react';
import { ToastProvider } from '@brewday/ui/components/toast';
import { createMemoryRouter, RouterProvider } from 'react-router';

import { core } from '../../../core';
import { createDataCommands } from '../../../data/commands';
import { createDataHooks } from '../../../data/hooks';
import { createPlannerService } from '../../../data/planner';
import { makeTestDb } from '../../../data/testing/testDb';
import { routes } from '../index';
import { StockDepsContext, type StockDeps } from '../hooks/stockDeps';

/** Monday 14 December 2026, 07:30 local time. */
export const START = new Date(2026, 11, 14, 7, 30, 0, 0);

export function makeHarness(start: Date = START) {
  // Moves on one second per reading, so log entries keep the order they were written in.
  let current = start.getTime();
  const now = () => {
    const d = new Date(current);
    current += 1000;
    return d;
  };
  const db = makeTestDb({ now });
  const planner = createPlannerService(core, db, { now, debounceMs: 0 });
  const hooks = createDataHooks({ db, core, now });
  const commands = createDataCommands({ db, core, planner, now, onReplanError: () => {} });
  const deps: StockDeps = {
    useBags: hooks.useBags,
    useBagStates: hooks.useBagStates,
    useWarnings: hooks.useWarnings,
    useLog: hooks.useLog,
    useMethods: hooks.useMethods,
    addBag: commands.addBag,
    updateBag: commands.updateBag,
    correctGrams: commands.correctGrams,
    finishBag: commands.finishBag,
    deleteBag: commands.deleteBag,
    setStorage: commands.setStorage,
    defaultCurve: core.defaultCurve,
    now,
  };
  return {
    db,
    planner,
    hooks,
    commands,
    deps,
    setNow(d: Date) {
      current = d.getTime();
    },
  };
}

export type Harness = ReturnType<typeof makeHarness>;

export function renderStock(h: Harness, path = '/stock') {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  const utils = render(
    <StockDepsContext.Provider value={h.deps}>
      <ToastProvider>
        <RouterProvider router={router} />
      </ToastProvider>
    </StockDepsContext.Provider>,
  );
  return { router, ...utils };
}
