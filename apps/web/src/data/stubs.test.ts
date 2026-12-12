import { describe, expect, it } from 'vitest';

import { NotImplementedError } from '../contracts';
import { core } from '../core';
import { dataCommands, dataHooks } from '.';
import { BrewdayDB } from './db';
import { createPlannerService, runPlan } from './planner';

const HOOKS = [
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
const COMMANDS = [
  'addBag',
  'updateBag',
  'setRanks',
  'logBrewed',
  'undoBrewed',
  'swap',
  'rate',
  'correctGrams',
  'finishBag',
  'setStorage',
  'setDayPlan',
  'setLock',
  'updateSettings',
  'upsertMethod',
  'exportAll',
  'requestPersistentStorage',
];

/** Passes whether a stub throws at once or returns a rejected promise. */
async function expectNotImplemented(fn: () => unknown): Promise<void> {
  await expect(Promise.resolve().then(fn)).rejects.toBeInstanceOf(NotImplementedError);
}

describe('data stubs', () => {
  it('has exactly the DataHooks and DataCommands members', () => {
    expect(Object.keys(dataHooks).sort()).toEqual([...HOOKS].sort());
    expect(Object.keys(dataCommands).sort()).toEqual([...COMMANDS].sort());
  });

  it.each(HOOKS)('hook %s throws NotImplementedError', async (name) => {
    await expectNotImplemented(dataHooks[name as keyof typeof dataHooks] as () => unknown);
  });

  it.each(COMMANDS)('command %s throws NotImplementedError', async (name) => {
    await expectNotImplemented(dataCommands[name as keyof typeof dataCommands] as () => unknown);
  });

  it('planner.replan and runPlan throw NotImplementedError', async () => {
    const planner = createPlannerService(core, new BrewdayDB('stub-test'));
    await expectNotImplemented(() => planner.replan('manual'));
    await expectNotImplemented(() => runPlan({} as never));
  });
});
