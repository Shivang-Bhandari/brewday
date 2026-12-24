import { renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { addDays } from '../contracts';
import type { DataCommands, DataHooks, PlannerService } from '../contracts';
import { createDataCommands } from './commands';
import type { BrewdayDB } from './db';
import { defaultDayPlanId } from './defaults';
import { createDataHooks } from './hooks';
import { createPlannerService } from './planner';
import { createFakeCore, type FakeCore } from './testing/fakeCore';
import { makeTestDb, steppingClock, TEST_NOW } from './testing/testDb';

const TODAY = '2026-12-14';

let db: BrewdayDB;
let core: FakeCore;
let hooks: DataHooks;
let cmd: DataCommands;
let planner: PlannerService;

beforeEach(() => {
  db = makeTestDb();
  core = createFakeCore();
  hooks = createDataHooks({ db, core, now: () => TEST_NOW });
  // A long debounce, so only the explicit replans below write assignments.
  planner = createPlannerService(core, db, { now: () => TEST_NOW, debounceMs: 60_000 });
  cmd = createDataCommands({ db, core, planner, now: steppingClock(), onReplanError: () => {} });
});

afterEach(async () => {
  db.close();
  await db.delete();
});

describe('every hook returns undefined while loading', () => {
  it.each<[string, (h: DataHooks) => unknown]>([
    ['useSettings', (h) => h.useSettings()],
    ['useBags', (h) => h.useBags()],
    ['useBag', (h) => h.useBag('missing')],
    ['useBagStates', (h) => h.useBagStates()],
    ['useMethods', (h) => h.useMethods()],
    ['useDayPlans', (h) => h.useDayPlans(TODAY, 7)],
    ['useAssignments', (h) => h.useAssignments(TODAY, 7)],
    ['useWarnings', (h) => h.useWarnings()],
    ['useLog', (h) => h.useLog()],
  ])('%s', async (_name, call) => {
    const { result } = renderHook(() => call(hooks));
    expect(result.current).toBeUndefined();
    // Then it settles on a value (useBag of a missing id stays undefined by design).
    if (_name !== 'useBag') await waitFor(() => expect(result.current).toBeDefined());
  });
});

describe('hooks re-render after a command commits', () => {
  it('useSettings', async () => {
    const { result } = renderHook(() => hooks.useSettings());
    await waitFor(() => expect(result.current?.onboardingDone).toBe(false));
    await cmd.updateSettings({ onboardingDone: true });
    await waitFor(() => expect(result.current?.onboardingDone).toBe(true));
  });

  it('useBags, with and without a status filter, in rank order', async () => {
    const all = renderHook(() => hooks.useBags());
    const resting = renderHook(() => hooks.useBags({ status: ['resting'] }));
    await waitFor(() => expect(all.result.current).toEqual([]));
    const a = await cmd.addBag({ name: 'A', roastDate: '2026-12-01' });
    const b = await cmd.addBag({ name: 'B', roastDate: '2026-12-13' });
    await waitFor(() => expect(all.result.current?.map((x) => x.name)).toEqual(['A', 'B']));
    await waitFor(() => expect(resting.result.current?.map((x) => x.id)).toEqual([b.id]));
    await cmd.setRanks([b.id, a.id]);
    await waitFor(() => expect(all.result.current?.map((x) => x.name)).toEqual(['B', 'A']));
    const c = await cmd.addBag({ name: 'C', roastDate: '2026-12-01' });
    await cmd.finishBag(b.id);
    // Finished bags come last; the others keep their renumbered ranks.
    await waitFor(() => expect(all.result.current?.map((x) => x.name)).toEqual(['A', 'C', 'B']));
    expect(all.result.current?.map((x) => x.rank)).toEqual([1, 2, 1]);
    expect(c.rank).toBe(3);
  });

  it('useBag follows its id and the row', async () => {
    const a = await cmd.addBag({ name: 'A' });
    const b = await cmd.addBag({ name: 'B' });
    const { result, rerender } = renderHook(({ id }) => hooks.useBag(id), {
      initialProps: { id: a.id },
    });
    await waitFor(() => expect(result.current?.name).toBe('A'));
    await cmd.updateBag(a.id, { name: 'A2' });
    await waitFor(() => expect(result.current?.name).toBe('A2'));
    rerender({ id: b.id });
    await waitFor(() => expect(result.current?.name).toBe('B'));
  });

  it('useBagStates computes grams and doses left and drops finished bags', async () => {
    const a = await cmd.addBag({ name: 'A', roastDate: '2026-12-01' });
    const b = await cmd.addBag({ name: 'B', roastDate: '2026-12-01' });
    const { result } = renderHook(() => hooks.useBagStates());
    await waitFor(() => expect(result.current).toHaveLength(2));
    expect(result.current?.[0]).toMatchObject({ gramsLeft: 250, dosesLeft: 16, ageDays: 13 });
    const brew = await cmd.logBrewed(TODAY, 0, a.id);
    await waitFor(() => expect(result.current?.[0]?.gramsLeft).toBe(235));
    await cmd.undoBrewed(brew.id);
    await waitFor(() => expect(result.current?.[0]?.gramsLeft).toBe(250));
    await cmd.finishBag(b.id);
    await waitFor(() => expect(result.current?.map((s) => s.bag.id)).toEqual([a.id]));
  });

  it('useMethods', async () => {
    const { result } = renderHook(() => hooks.useMethods());
    await waitFor(() => expect(result.current).toHaveLength(2));
    await cmd.upsertMethod({ name: 'Espresso', minutes: 3 });
    await waitFor(() =>
      expect(result.current?.map((m) => m.name)).toEqual(['AeroPress', 'Espresso', 'Pour-over']),
    );
  });

  it('useDayPlans returns exactly count days, filling defaults without writing them', async () => {
    const { result, rerender } = renderHook(({ count }) => hooks.useDayPlans(TODAY, count), {
      initialProps: { count: 7 },
    });
    await waitFor(() => expect(result.current).toHaveLength(7));
    expect(result.current?.[0]).toMatchObject({
      id: defaultDayPlanId(TODAY),
      date: TODAY,
      busyness: 3,
      important: false,
      brewMinutes: 10,
      source: 'default',
    });
    expect(await db.dayPlans.count()).toBe(0);
    await cmd.setDayPlan(addDays(TODAY, 3), { busyness: 5, important: true });
    await waitFor(() =>
      expect(result.current?.[3]).toMatchObject({ busyness: 5, important: true, source: 'manual' }),
    );
    expect(result.current?.map((d) => d.date)).toEqual(
      Array.from({ length: 7 }, (_, i) => addDays(TODAY, i)),
    );
    rerender({ count: 0 });
    await waitFor(() => expect(result.current).toEqual([]));
  });

  it('useAssignments and useWarnings follow the latest plan', async () => {
    await cmd.addBag({ name: 'Only', roastDate: '2026-12-01' });
    const slots = renderHook(() => hooks.useAssignments(addDays(TODAY, 1), 3));
    const warnings = renderHook(() => hooks.useWarnings());
    await waitFor(() => expect(slots.result.current).toEqual([]));
    await waitFor(() => expect(warnings.result.current).toEqual([]));
    await planner.replan('manual');
    await waitFor(() =>
      expect(slots.result.current?.map((s) => s.date)).toEqual([
        addDays(TODAY, 1),
        addDays(TODAY, 2),
        addDays(TODAY, 3),
      ]),
    );
    await waitFor(() =>
      expect(warnings.result.current).toEqual([{ type: 'small_rotation', bagCount: 1 }]),
    );
  });

  it('useLog filters by bag (undo entries included) and by date', async () => {
    const a = await cmd.addBag({ name: 'A', roastDate: '2026-12-01' });
    const b = await cmd.addBag({ name: 'B', roastDate: '2026-12-01' });
    const forA = renderHook(() => hooks.useLog({ bagId: a.id }));
    const since = renderHook(() => hooks.useLog({ since: addDays(TODAY, 1) }));
    const sinceToday = renderHook(() => hooks.useLog({ since: TODAY }));
    await waitFor(() => expect(forA.result.current?.map((e) => e.type)).toEqual(['bag_added']));
    await waitFor(() => expect(since.result.current).toEqual([]));
    const brew = await cmd.logBrewed(TODAY, 0, a.id);
    await cmd.undoBrewed(brew.id);
    await cmd.rate(b.id, TODAY, 'up');
    await waitFor(() =>
      expect(forA.result.current?.map((e) => e.type).sort()).toEqual([
        'bag_added',
        'brewed',
        'storage_changed', // the brew opened the bag
        'storage_changed', // and the undo sealed it again
        'unbrewed',
      ]),
    );
    await planner.replan('manual');
    const tomorrow = addDays(TODAY, 1);
    const planned = await db.assignments.where('[date+slot]').equals([tomorrow, 0]).first();
    const other = planned?.bagId === a.id ? b.id : a.id;
    await cmd.swap(tomorrow, 0, other, 'mood');
    await waitFor(() => expect(forA.result.current?.at(-1)?.type).toBe('swapped'));
    expect(since.result.current).toEqual([]);
    await waitFor(() => expect(sinceToday.result.current).toHaveLength(8));
  });
});
