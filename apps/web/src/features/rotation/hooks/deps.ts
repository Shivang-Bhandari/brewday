/*
 * What the rotation screens need from the data layer, read through a context so tests can
 * run the screens on a test database with a fixed clock. The default is the real data layer.
 * Screens read data only with these hooks and change it only with these commands.
 */
import { createContext, useContext } from 'react';

import type { DataCommands, DataHooks } from '../../../contracts';
import { dataCommands, dataHooks } from '../../../data';

export type RotationHooks = Pick<
  DataHooks,
  | 'useSettings'
  | 'useBags'
  | 'useBagStates'
  | 'useMethods'
  | 'useDayPlans'
  | 'useAssignments'
  | 'useWarnings'
>;

export type RotationCommands = Pick<DataCommands, 'setRanks' | 'setDayPlan' | 'setLock'>;

export interface RotationDeps {
  hooks: RotationHooks;
  commands: RotationCommands;
  /** The clock, for today's date. */
  now: () => Date;
}

export const defaultRotationDeps: RotationDeps = {
  hooks: dataHooks,
  commands: dataCommands,
  now: () => new Date(),
};

export const RotationDepsContext = createContext<RotationDeps>(defaultRotationDeps);

export function useRotationDeps(): RotationDeps {
  return useContext(RotationDepsContext);
}
