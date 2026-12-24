import { describe, expect, it } from 'vitest';

import type { DataCommands, DataHooks } from '../contracts';
import { data, dataCommands, dataHooks, planner } from '.';

const HOOKS: (keyof DataHooks)[] = [
  'useSettings',
  'useBags',
  'useBag',
  'useBagStates',
  'useMethods',
  'useDayPlans',
  'useAssignments',
  'useWarnings',
  'useLog',
];
const COMMANDS: (keyof DataCommands)[] = [
  'addBag',
  'updateBag',
  'setRanks',
  'logBrewed',
  'undoBrewed',
  'swap',
  'rate',
  'correctGrams',
  'finishBag',
  'deleteBag',
  'setStorage',
  'setDayPlan',
  'setLock',
  'updateSettings',
  'upsertMethod',
  'exportAll',
  'requestPersistentStorage',
];

describe('public data layer', () => {
  it('has exactly the DataHooks and DataCommands members, as functions', () => {
    expect(Object.keys(dataHooks).sort()).toEqual([...HOOKS].sort());
    expect(Object.keys(dataCommands).sort()).toEqual([...COMMANDS].sort());
    expect(Object.keys(data).sort()).toEqual([...HOOKS, ...COMMANDS].sort());
    for (const fn of Object.values(data)) expect(typeof fn).toBe('function');
    expect(typeof planner.replan).toBe('function');
  });
});
