/*
 * What the stock screens need from the data layer and the core, in one context so tests
 * can pass a data layer built on their own test database and clock. The app uses the
 * real data layer (the default value), so nothing has to provide this context.
 */
import { createContext, useContext } from 'react';

import { core } from '../../../core';
import type { Bag, DataCommands, DataHooks, FreshnessCurve } from '../../../contracts';
import { data } from '../../../data';

export interface StockDeps {
  useBags: DataHooks['useBags'];
  useBagStates: DataHooks['useBagStates'];
  useWarnings: DataHooks['useWarnings'];
  useLog: DataHooks['useLog'];
  useMethods: DataHooks['useMethods'];
  addBag: DataCommands['addBag'];
  updateBag: DataCommands['updateBag'];
  correctGrams: DataCommands['correctGrams'];
  finishBag: DataCommands['finishBag'];
  deleteBag: DataCommands['deleteBag'];
  setStorage: DataCommands['setStorage'];
  /** The curve a bag gets by default (Reset to default uses it). */
  defaultCurve: (roastLevel?: Bag['roastLevel']) => FreshnessCurve;
  /** The clock, for today's date (roast dates cannot be in the future). */
  now: () => Date;
}

export const defaultStockDeps: StockDeps = {
  useBags: data.useBags,
  useBagStates: data.useBagStates,
  useWarnings: data.useWarnings,
  useLog: data.useLog,
  useMethods: data.useMethods,
  addBag: data.addBag,
  updateBag: data.updateBag,
  correctGrams: data.correctGrams,
  finishBag: data.finishBag,
  deleteBag: data.deleteBag,
  setStorage: data.setStorage,
  defaultCurve: core.defaultCurve,
  now: () => new Date(),
};

export const StockDepsContext = createContext<StockDeps>(defaultStockDeps);

export function useStockDeps(): StockDeps {
  return useContext(StockDepsContext);
}
