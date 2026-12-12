/*
 * What the Today screen needs from the data layer, passed through a context so tests can
 * run the screen on their own database and clock. The app uses the real data layer.
 */
import { createContext, useContext } from 'react';

import type { DataCommands, DataHooks } from '../../../contracts';
import { data } from '../../../data';

export type TodayHooks = Pick<
  DataHooks,
  | 'useSettings'
  | 'useBags'
  | 'useBagStates'
  | 'useMethods'
  | 'useDayPlans'
  | 'useAssignments'
  | 'useWarnings'
  | 'useLog'
>;

export type TodayCommands = Pick<DataCommands, 'logBrewed' | 'undoBrewed' | 'swap' | 'rate'>;

export interface TodayDeps {
  hooks: TodayHooks;
  commands: TodayCommands;
  /** The clock. Today's date comes from it. */
  now: () => Date;
}

const defaultDeps: TodayDeps = {
  hooks: data,
  commands: data,
  now: () => new Date(),
};

export const TodayDepsContext = createContext<TodayDeps>(defaultDeps);

export function useTodayDeps(): TodayDeps {
  return useContext(TodayDepsContext);
}
