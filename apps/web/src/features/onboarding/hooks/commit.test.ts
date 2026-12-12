import { describe, expect, it, vi } from 'vitest';

import type { Bag, PlanResult } from '../../../contracts';
import { commitOnboarding, HARD_DAY, ORDINARY_DAY } from './commit';
import { initialState, type OnboardingState } from './flowState';

function fakeCommands() {
  let n = 0;
  return {
    addBag: vi.fn(
      async (input: { name: string }) => ({ id: `new-${++n}`, name: input.name }) as Bag,
    ),
    setRanks: vi.fn(async () => {}),
    setDayPlan: vi.fn(async () => {}),
    requestPersistentStorage: vi.fn(async () => false),
  };
}

const planner = {
  replan: vi.fn(async (): Promise<PlanResult> => ({ slots: [], warnings: [], score: 0 })),
};

function stateWith(patch: Partial<OnboardingState>): OnboardingState {
  const s = initialState(['a', 'b']);
  return {
    ...s,
    draftBags: [
      { key: 'a', name: 'Kenya AA', showExactDate: false },
      { key: 'b', name: 'Huila', showExactDate: false, savedId: 'saved-b' },
    ],
    ...patch,
  };
}

describe('commitOnboarding', () => {
  it('adds only unsaved drafts, ranks drafts before older bags, and plans once', async () => {
    const commands = fakeCommands();
    const saved: [string, string][] = [];
    await commitOnboarding({
      state: stateWith({}),
      commands,
      planner,
      otherActiveBagIds: ['saved-b', 'older-1'],
      window: ['2026-12-14'],
      onBagSaved: (key, id) => saved.push([key, id]),
      onHardDaysSaved: () => {},
    });
    expect(commands.addBag).toHaveBeenCalledTimes(1);
    expect(saved).toEqual([['a', 'new-1']]);
    expect(commands.setRanks).toHaveBeenCalledWith(['new-1', 'saved-b', 'older-1']);
    expect(commands.requestPersistentStorage).toHaveBeenCalledTimes(1);
    expect(planner.replan).toHaveBeenCalledWith('manual');
  });

  it('marks hard days in the window and resets ones unmarked since the last pass', async () => {
    const commands = fakeCommands();
    const onHardDaysSaved = vi.fn();
    await commitOnboarding({
      state: stateWith({
        hardDays: ['2026-12-15', '2026-12-30'],
        savedHardDays: ['2026-12-15', '2026-12-16'],
      }),
      commands,
      planner,
      otherActiveBagIds: [],
      window: ['2026-12-14', '2026-12-15', '2026-12-16'],
      onBagSaved: () => {},
      onHardDaysSaved,
    });
    expect(commands.setDayPlan.mock.calls).toEqual([
      ['2026-12-15', HARD_DAY],
      ['2026-12-16', ORDINARY_DAY],
    ]);
    expect(onHardDaysSaved).toHaveBeenCalledWith(['2026-12-15']);
  });
});
