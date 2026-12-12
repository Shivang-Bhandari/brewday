/*
 * Test-only helpers: the real data layer and the real core on a fresh fake-indexeddb
 * database, with a fixed start time. Imported only by *.test.tsx files.
 */
import { render } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { vi } from 'vitest';

import { core } from '../../../core';
import { createDataCommands } from '../../../data/commands';
import { createDataHooks } from '../../../data/hooks';
import { createPlannerService } from '../../../data/planner';
import { makeTestDb } from '../../../data/testing/testDb';
import { routes } from '../index';
import { SettingsDepsContext, type SettingsDeps } from '../hooks/settingsDeps';

/** Monday 14 December 2026, 07:30 local time. */
export const START = new Date(2026, 11, 14, 7, 30, 0, 0);

export function makeHarness() {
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
  const download = vi.fn<(blob: Blob, fileName: string) => void>();
  const deps: SettingsDeps = {
    useSettings: hooks.useSettings,
    useMethods: hooks.useMethods,
    updateSettings: commands.updateSettings,
    upsertMethod: commands.upsertMethod,
    exportAll: commands.exportAll,
    requestPersistentStorage: vi.fn(async () => true),
    checkPersisted: vi.fn(async () => false),
    download,
    appVersion: '1.2.3',
    now,
  };
  return { db, planner, hooks, commands, deps, download };
}

export type Harness = ReturnType<typeof makeHarness>;

export function renderSettings(h: Harness) {
  const router = createMemoryRouter(routes, { initialEntries: ['/settings'] });
  return render(
    <SettingsDepsContext.Provider value={h.deps}>
      <RouterProvider router={router} />
    </SettingsDepsContext.Provider>,
  );
}
