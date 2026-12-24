/*
 * What the passport screens need from the data layer, in one context so tests can pass
 * one built on their own test database and clock. The app uses the default value.
 */
import { createContext, useContext } from 'react';

import type { DataCommands, DataHooks } from '../../../contracts';
import { data } from '../../../data';

export interface PassportDeps {
  useBags: DataHooks['useBags'];
  useLog: DataHooks['useLog'];
  useDayPlans: DataHooks['useDayPlans'];
  updateBag: DataCommands['updateBag'];
  now: () => Date;
}

export const PassportDepsContext = createContext<PassportDeps>({
  useBags: data.useBags,
  useLog: data.useLog,
  useDayPlans: data.useDayPlans,
  updateBag: data.updateBag,
  now: () => new Date(),
});

export function usePassportDeps(): PassportDeps {
  return useContext(PassportDepsContext);
}
