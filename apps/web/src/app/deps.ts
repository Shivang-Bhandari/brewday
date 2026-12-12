/*
 * What the shell needs from the data layer, passed in rather than imported where it is
 * used, so shell tests can run on fixtures while package 3 builds the real hooks.
 */
import { createContext, useContext } from 'react';

import type { DataHooks, PlannerService } from '../contracts';

export interface ShellDeps {
  useSettings: DataHooks['useSettings'];
  planner: PlannerService;
  /** The clock. Injected so tests can move time. */
  now: () => Date;
}

export const ShellDepsContext = createContext<ShellDeps | null>(null);

export function useShellDeps(): ShellDeps {
  const deps = useContext(ShellDepsContext);
  if (!deps) throw new Error('useShellDeps must be used inside <App>');
  return deps;
}
