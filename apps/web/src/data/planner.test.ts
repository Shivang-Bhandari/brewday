import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { addDays, newId } from '../contracts';
import type { Assignment, Bag, PlanInput, PlanResult } from '../contracts';
import { toISODateTime } from './clock';
import { createDataCommands } from './commands';
import type { BrewdayDB } from './db';
import { createPlannerService, readPlanInput, REPLAN_DEBOUNCE_MS, runPlan } from './planner';
import { createFakeCore, FAKE_REASON, fakePlan, type FakeCore } from './testing/fakeCore';
import { makeTestDb, steppingClock, TEST_NOW } from './testing/testDb';

const TODAY = '2026-12-14';
const STAMP = toISODateTime(TEST_NOW);

let db: BrewdayDB;
let core: FakeCore;

beforeEach(() => {
  db = makeTestDb();
  core = createFakeCore();
});

afterEach(async () => {
  await db.delete();
});

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function planner(options: Parameters<typeof createPlannerService>[2] = {}) {
  return createPlannerService(core, db, { now: () => TEST_NOW, debounceMs: 20, ...options });
}

/** Two rested bags through the real commands (with a planner that does nothing). */
async function twoBags(): Promise<[Bag, Bag]> {
  const cmd = createDataCommands({
    db,
    core,
    planner: { replan: () => Promise.resolve({ slots: [], warnings: [], score: 0 }) },
    now: steppingClock(),
  });
  const a = await cmd.addBag({ name: 'A', roastDate: '2026-12-01' });
  const b = await cmd.addBag({ name: 'B', roastDate: '2026-12-01' });
  return [a, b];
}

async function addAssignment(fields: Partial<Assignment> & Pick<Assignment, 'date' | 'bagId'>) {
  const method = (await db.methods.toArray())[0]!;
  const row: Assignment = {
    id: newId(),
    createdAt: STAMP,
    updatedAt: STAMP,
    slot: 0,
    methodId: method.id,
    locked: false,
    reason: 'old',
    generatedAt: STAMP,
    ...fields,
  };
  await db.assignments.add(row);
  return row;
}

async function slotsByDate(): Promise<Assignment[]> {
  return db.assignments.orderBy('[date+slot]').toArray();
}

describe('replan', () => {
  it('feeds the core the window, bags with grams left, methods and locks, then saves the plan', async () => {
    const [a, b] = await twoBags();
    await db.dayPlans.add({
      id: newId(),
      createdAt: STAMP,
      updatedAt: STAMP,
      date: addDays(TODAY, 3),
      busyness: 5,
      important: true,
      brewMinutes: 12,
      source: 'manual',
    });
    const result = await planner().replan('manual');

    expect(core.planCalls).toHaveLength(1);
    const input = core.planCalls[0]!;
    expect(input.today).toBe(TODAY);
    expect(input.days.map((d) => d.date)).toEqual(
      Array.from({ length: 7 }, (_, i) => addDays(TODAY, i)),
    );
    expect(input.days.map((d) => d.source)).toEqual([
      'default',
      'default',
      'default',
      'manual',
      'default',
      'default',
      'default',
    ]);
    expect(input.bags.map((s) => [s.bag.id, s.gramsLeft, s.dosesLeft, s.ageDays])).toEqual([
      [a.id, 250, 16, 13],
      [b.id, 250, 16, 13],
    ]);
    expect(input.methods.map((m) => m.name)).toEqual(['AeroPress', 'Pour-over']);
    expect(input.locked).toEqual([]);

    const saved = await slotsByDate();
    expect(saved).toHaveLength(7);
    expect(saved.map((s) => s.bagId)).toEqual(result.slots.map((s) => s.bagId));
    expect(saved[0]).toMatchObject({
      date: TODAY,
      slot: 0,
      locked: false,
      reason: FAKE_REASON,
      generatedAt: STAMP,
      createdAt: STAMP,
      updatedAt: STAMP,
    });
    expect(await db.planMeta.get('latest')).toEqual({
      id: 'latest',
      warnings: result.warnings,
      score: result.score,
      generatedAt: STAMP,
    });
  });

  it('leaves out finished bags and counts brews in grams left', async () => {
    const [a, b] = await twoBags();
    const cmd = createDataCommands({
      db,
      core,
      planner: { replan: () => Promise.resolve({ slots: [], warnings: [], score: 0 }) },
      now: steppingClock(),
    });
    await cmd.logBrewed(addDays(TODAY, -1), 0, a.id);
    await cmd.finishBag(b.id);
    await planner().replan('manual');
    expect(core.planCalls[0]!.bags.map((s) => [s.bag.name, s.gramsLeft])).toEqual([['A', 235]]);
  });

  it('keeps locked slots and replaces only unlocked ones from today on', async () => {
    const [a, b] = await twoBags();
    const locked = await addAssignment({ date: TODAY, slot: 0, bagId: b.id, locked: true });
    const unlocked = await addAssignment({ date: addDays(TODAY, 1), bagId: b.id });
    await planner().replan('manual');

    expect(core.planCalls[0]!.locked).toEqual([locked]);
    expect(await db.assignments.get(locked.id)).toEqual(locked);
    expect(await db.assignments.get(unlocked.id)).toBeUndefined();
    const saved = await slotsByDate();
    expect(saved.filter((s) => s.date === TODAY)).toEqual([locked]);
    expect(saved.find((s) => s.date === addDays(TODAY, 1))?.bagId).toBe(a.id);
  });

  it('never changes days before today, even if the core returns them', async () => {
    const [a, b] = await twoBags();
    const past = await addAssignment({ date: addDays(TODAY, -1), bagId: a.id });
    const lockedPast = await addAssignment({
      date: addDays(TODAY, -2),
      bagId: b.id,
      locked: true,
    });
    core = createFakeCore({
      plan: (input: PlanInput) => {
        const result = fakePlan(input);
        const extra = { ...result.slots[0]!, date: addDays(TODAY, -1), bagId: b.id };
        return { ...result, slots: [extra, ...result.slots] };
      },
    });
    await planner().replan('manual');
    expect(await db.assignments.get(past.id)).toEqual(past);
    expect(await db.assignments.get(lockedPast.id)).toEqual(lockedPast);
    expect(await db.assignments.where('date').below(TODAY).count()).toBe(2);
    expect(core.planCalls[0]!.locked).toEqual([]);
  });

  it("keeps a locked slot whose bag is finished, and doesn't plan over it", async () => {
    const [a, b] = await twoBags();
    const brewed = await addAssignment({ date: TODAY, bagId: b.id, locked: true });
    await db.bags.update(b.id, { status: 'finished' });
    const result = await planner().replan('manual');
    expect(core.planCalls[0]!.locked).toEqual([]);
    expect(result.slots.some((s) => s.date === TODAY)).toBe(false);
    const today = await db.assignments.where('date').equals(TODAY).toArray();
    expect(today).toEqual([brewed]);
    expect((await slotsByDate()).filter((s) => s.date > TODAY).every((s) => s.bagId === a.id)).toBe(
      true,
    );
  });

  it('a failed plan leaves the stored plan and its warnings in place', async () => {
    await twoBags();
    await planner().replan('manual');
    const before = await slotsByDate();
    const metaBefore = await db.planMeta.get('latest');
    core = createFakeCore({
      plan: () => {
        throw new Error('core blew up');
      },
    });
    await expect(planner().replan('manual')).rejects.toThrow('core blew up');
    expect(await slotsByDate()).toEqual(before);
    expect(await db.planMeta.get('latest')).toEqual(metaBefore);
  });

  it('runs on the planDays and cupsPerDay in settings', async () => {
    await twoBags();
    const settings = (await db.settings.toCollection().first())!;
    await db.settings.update(settings.id, { planDays: 3, cupsPerDay: 2 });
    await planner().replan('open');
    expect(core.planCalls[0]!.days).toHaveLength(3);
    expect(await db.assignments.count()).toBe(6);
  });
});

describe('scheduling', () => {
  it('debounces data_changed: a burst runs one plan, and every caller gets its result', async () => {
    await twoBags();
    const service = planner();
    const calls = Array.from({ length: 5 }, () => service.replan('data_changed'));
    await sleep(5);
    expect(core.planCalls).toHaveLength(0);
    const results = await Promise.all(calls);
    expect(core.planCalls).toHaveLength(1);
    expect(new Set(results).size).toBe(1);
  });

  it('waits the brief’s 300 ms by default', async () => {
    expect(REPLAN_DEBOUNCE_MS).toBe(300);
    await twoBags();
    const service = createPlannerService(core, db, { now: () => TEST_NOW });
    const done = service.replan('data_changed');
    await sleep(150);
    expect(core.planCalls).toHaveLength(0);
    await done;
    expect(core.planCalls).toHaveLength(1);
  });

  it('runs one plan at a time and folds calls made during a run into one follow-up', async () => {
    await twoBags();
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    let active = 0;
    let maxActive = 0;
    let runs = 0;
    const service = planner({
      run: async (input, c): Promise<PlanResult> => {
        runs += 1;
        active += 1;
        maxActive = Math.max(maxActive, active);
        if (runs === 1) await gate;
        const result = await runPlan(input, c);
        active -= 1;
        return result;
      },
    });
    const first = service.replan('manual');
    await sleep(5);
    const second = service.replan('day_changed');
    const third = service.replan('manual');
    expect(second).toBe(third);
    release();
    await Promise.all([first, second, third]);
    expect(runs).toBe(2);
    expect(maxActive).toBe(1);
    // A call after everything settled starts a fresh run.
    await service.replan('manual');
    expect(runs).toBe(3);
  });

  it('a failed run does not block the next one', async () => {
    await twoBags();
    let fail = true;
    const service = planner({
      run: (input, c) => (fail ? Promise.reject(new Error('once')) : runPlan(input, c)),
    });
    await expect(service.replan('manual')).rejects.toThrow('once');
    fail = false;
    await expect(service.replan('manual')).resolves.toMatchObject({ score: 7 });
  });
});

describe('runPlan', () => {
  it('calls core.plan and turns a throw into a rejection', async () => {
    const input = { marker: true } as unknown as PlanInput;
    const ok = createFakeCore({ plan: () => ({ slots: [], warnings: [], score: 1 }) });
    await expect(runPlan(input, ok)).resolves.toEqual({ slots: [], warnings: [], score: 1 });
    expect(ok.planCalls).toEqual([input]);
    const bad = createFakeCore({
      plan: () => {
        throw new Error('nope');
      },
    });
    await expect(runPlan(input, bad)).rejects.toThrow('nope');
  });
});

describe('commands and planner together', () => {
  it('a command leads to a debounced replan that saves assignments', async () => {
    const service = planner();
    const cmd = createDataCommands({ db, core, planner: service, now: steppingClock() });
    await cmd.addBag({ name: 'A', roastDate: '2026-12-01' });
    await cmd.addBag({ name: 'B', roastDate: '2026-12-01' });
    await cmd.setDayPlan(TODAY, { busyness: 4 });
    expect(await db.assignments.count()).toBe(0);
    await sleep(80);
    expect(core.planCalls).toHaveLength(1);
    expect(await db.assignments.count()).toBe(7);
  });
});

describe('readPlanInput', () => {
  const noReplan = { replan: () => Promise.resolve({ slots: [], warnings: [], score: 0 }) };

  it('adds a brewed, locked slot back to its bag so the core does not count it twice', async () => {
    const [a] = await twoBags();
    await addAssignment({ date: TODAY, bagId: a.id });
    const before = (await readPlanInput(core, db, TODAY)).input.bags.find(
      (s) => s.bag.id === a.id,
    )!;

    const cmd = createDataCommands({ db, core, planner: noReplan, now: steppingClock() });
    await cmd.logBrewed(TODAY, 0, a.id);

    const { input } = await readPlanInput(core, db, TODAY);
    const after = input.bags.find((s) => s.bag.id === a.id)!;
    expect(input.locked.map((l) => [l.date, l.slot, l.bagId])).toEqual([[TODAY, 0, a.id]]);
    expect(after.gramsLeft).toBe(before.gramsLeft);
    expect(after.dosesLeft).toBe(before.dosesLeft);
  });

  it('leaves a locked slot that was not brewed alone', async () => {
    const [a] = await twoBags();
    await addAssignment({ date: TODAY, bagId: a.id, locked: true });
    const before = (await readPlanInput(core, db, TODAY)).input.bags.find(
      (s) => s.bag.id === a.id,
    )!;
    expect(before.gramsLeft).toBe(a.gramsTotal);
  });

  it('stops adding back once the brew is undone', async () => {
    const [a] = await twoBags();
    await addAssignment({ date: TODAY, bagId: a.id });
    const cmd = createDataCommands({ db, core, planner: noReplan, now: steppingClock() });
    const entry = await cmd.logBrewed(TODAY, 0, a.id);
    await cmd.undoBrewed(entry.id);
    const { input } = await readPlanInput(core, db, TODAY);
    const after = input.bags.find((s) => s.bag.id === a.id)!;
    expect(after.gramsLeft).toBe(a.gramsTotal);
  });
});
