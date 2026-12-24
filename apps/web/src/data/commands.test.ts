import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { addDays, newId } from '../contracts';
import type { Assignment, Bag, DataCommands, LogEntry } from '../contracts';
import { toISODateTime } from './clock';
import { createDataCommands } from './commands';
import type { BrewdayDB } from './db';
import { LOCKED_REASON } from './defaults';
import { compareLog } from './repositories/log';
import { DataValidationError, RecordNotFoundError } from './errors';
import { createFakeCore, type FakeCore } from './testing/fakeCore';
import { makeTestDb, spyPlanner, steppingClock, TEST_NOW } from './testing/testDb';

const TODAY = '2026-12-14';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

let db: BrewdayDB;
let core: FakeCore;
let planner: ReturnType<typeof spyPlanner>;
let clock: ReturnType<typeof steppingClock>;
let cmd: DataCommands;

beforeEach(() => {
  db = makeTestDb();
  core = createFakeCore();
  planner = spyPlanner();
  clock = steppingClock();
  cmd = createDataCommands({ db, core, planner, now: clock });
});

afterEach(async () => {
  await db.delete();
});

/** Lets the replan request (queued after the transaction commits) run. */
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

async function methodIds(): Promise<{ pourOver: string; aeroPress: string }> {
  const methods = await db.methods.toArray();
  const find = (name: string) => methods.find((m) => m.name === name)!.id;
  return { pourOver: find('Pour-over'), aeroPress: find('AeroPress') };
}

async function addAssignment(fields: Partial<Assignment> & Pick<Assignment, 'date' | 'bagId'>) {
  const { pourOver } = await methodIds();
  const stamp = toISODateTime(TEST_NOW);
  const row: Assignment = {
    id: newId(),
    createdAt: stamp,
    updatedAt: stamp,
    slot: 0,
    methodId: pourOver,
    locked: false,
    reason: 'planned',
    generatedAt: stamp,
    ...fields,
  };
  await db.assignments.add(row);
  return row;
}

async function bag(id: string): Promise<Bag> {
  return (await db.bags.get(id))!;
}

async function logOf(type: LogEntry['type']): Promise<LogEntry[]> {
  return (await db.log.where('type').equals(type).toArray()).sort(compareLog);
}

/** Three rested bags, ranks 1..3. */
async function threeBags(): Promise<[Bag, Bag, Bag]> {
  const a = await cmd.addBag({ name: 'A', roastDate: '2026-12-01' });
  const b = await cmd.addBag({ name: 'B', roastDate: '2026-12-01' });
  const c = await cmd.addBag({ name: 'C', roastDate: '2026-12-01' });
  return [a, b, c];
}

describe('addBag', () => {
  it('writes a bag with the brief defaults and a bag_added entry', async () => {
    const added = await cmd.addBag({ name: '  Monsoon Honey ', roastDate: '2026-12-01' });
    const stored = await bag(added.id);
    expect(stored).toEqual(added);
    expect(stored).toMatchObject({
      name: 'Monsoon Honey',
      gramsTotal: 250,
      doseGrams: 15,
      rank: 1,
      methodIds: [],
      roastLevel: 'light',
      freshness: core.defaultCurve('light'),
      storage: 'sealed',
      frozenDays: 0,
      status: 'in_rotation',
    });
    expect(stored.id).toMatch(UUID);
    expect(stored.createdAt).toBe(stored.updatedAt);
    const [entry] = await logOf('bag_added');
    expect(entry).toMatchObject({ bagId: added.id, grams: 250, at: stored.createdAt });
    await flush();
    expect(planner.triggers).toEqual(['data_changed']);
  });

  it('stores the roast level chosen, with its curve, and rejects an unknown one', async () => {
    const dark = await cmd.addBag({ name: 'Dark', roastLevel: 'dark', roastDate: '2026-12-01' });
    expect(await bag(dark.id)).toMatchObject({
      roastLevel: 'dark',
      freshness: core.defaultCurve('dark'),
    });
    await expect(
      cmd.addBag({ name: 'X', roastLevel: 'blonde' as unknown as 'light' }),
    ).rejects.toBeInstanceOf(DataValidationError);
  });

  it('ranks each new bag last and uses settings for the dose', async () => {
    await cmd.updateSettings({ defaultDoseGrams: 18 });
    const a = await cmd.addBag({ name: 'A' });
    const b = await cmd.addBag({ name: 'B', gramsTotal: 500, storage: 'frozen' });
    expect([a.rank, b.rank]).toEqual([1, 2]);
    expect(b).toMatchObject({ doseGrams: 18, gramsTotal: 500, storage: 'frozen' });
  });

  it('is resting before restDays and in rotation from restDays on, or when age is unknown', async () => {
    const restDays = core.defaultCurve('light').restDays; // new bags default to light
    const young = await cmd.addBag({ name: 'Young', roastDate: addDays(TODAY, -(restDays - 1)) });
    const rested = await cmd.addBag({ name: 'Rested', roastDate: addDays(TODAY, -restDays) });
    const chip = await cmd.addBag({ name: 'Chip', ageChip: 'this_week' }); // 4 days
    const unknown = await cmd.addBag({ name: 'Unknown', ageChip: 'unknown' });
    expect([young.status, rested.status, chip.status, unknown.status]).toEqual([
      'resting',
      'in_rotation',
      'resting',
      'in_rotation',
    ]);
  });

  it('rejects bad input and writes nothing', async () => {
    await expect(cmd.addBag({ name: ' ' })).rejects.toBeInstanceOf(DataValidationError);
    await expect(cmd.addBag({ name: 'X', gramsTotal: -1 })).rejects.toBeInstanceOf(
      DataValidationError,
    );
    await expect(cmd.addBag({ name: 'X', roastDate: '2026-02-30' })).rejects.toBeInstanceOf(
      DataValidationError,
    );
    await expect(cmd.addBag({ name: 'X', methodIds: [newId()] })).rejects.toBeInstanceOf(
      RecordNotFoundError,
    );
    expect(await db.bags.count()).toBe(0);
    expect(await db.log.count()).toBe(0);
    await flush();
    expect(planner.triggers).toEqual([]);
  });
});

describe('where a coffee was grown (Kaapi passport)', () => {
  it('saves region, estate and crop, clears them, and refuses values it does not know', async () => {
    const { id } = await cmd.addBag({ name: 'Attikan' });
    await cmd.updateBag(id, { region: 'biligiris', estate: 'Attikan', harvestYear: 2025 });
    expect(await db.bags.get(id)).toMatchObject({
      region: 'biligiris',
      estate: 'Attikan',
      harvestYear: 2025,
    });
    await cmd.updateBag(id, { region: undefined, estate: undefined, harvestYear: undefined });
    const cleared = await db.bags.get(id);
    expect(cleared).not.toHaveProperty('region');
    expect(cleared).not.toHaveProperty('estate');

    await expect(cmd.updateBag(id, { region: 'atlantis' as never })).rejects.toThrow(/region/);
    await expect(cmd.updateBag(id, { estate: '  ' })).rejects.toThrow(/estate/);
    await expect(cmd.updateBag(id, { harvestYear: 25 })).rejects.toThrow(/harvestYear/);
  });

  it('keeps a bag saved before these fields existed, and puts them in the export', async () => {
    const old = await cmd.addBag({ name: 'Saved last week' });
    const before = await db.bags.get(old.id);
    await db.close();
    await db.open();
    expect(await db.bags.get(old.id)).toEqual(before);
    await cmd.updateBag(old.id, { region: 'coorg' });
    const file = JSON.parse(await (await cmd.exportAll()).text()) as {
      tables: { bags: { region?: string }[] };
    };
    expect(file.tables.bags[0]?.region).toBe('coorg');
  });
});

describe('updateBag', () => {
  it('patches fields and bumps updatedAt', async () => {
    const added = await cmd.addBag({ name: 'A' });
    const { aeroPress } = await methodIds();
    await cmd.updateBag(added.id, { name: 'A2', roastLevel: 'dark', methodIds: [aeroPress] });
    const stored = await bag(added.id);
    expect(stored).toMatchObject({ name: 'A2', roastLevel: 'dark', methodIds: [aeroPress] });
    expect(stored.updatedAt > added.updatedAt).toBe(true);
    expect(stored.createdAt).toBe(added.createdAt);
  });

  it('refuses fields that belong to other commands, bad values and unknown ids', async () => {
    const added = await cmd.addBag({ name: 'A' });
    await expect(cmd.updateBag(added.id, { rank: 3 })).rejects.toThrow(/setRanks/);
    await expect(cmd.updateBag(added.id, { status: 'finished' })).rejects.toThrow(/finishBag/);
    await expect(cmd.updateBag(added.id, { storage: 'open' })).rejects.toThrow(/setStorage/);
    await expect(cmd.updateBag(added.id, { doseGrams: -2 })).rejects.toBeInstanceOf(
      DataValidationError,
    );
    await expect(
      cmd.updateBag(added.id, {
        freshness: { restDays: 10, peakEndDay: 5, fadeEndDay: 20, floor: 0.3 },
      }),
    ).rejects.toBeInstanceOf(DataValidationError);
    await expect(cmd.updateBag(newId(), { name: 'B' })).rejects.toBeInstanceOf(RecordNotFoundError);
    await expect(cmd.updateBag(added.id, { methodIds: [newId()] })).rejects.toBeInstanceOf(
      RecordNotFoundError,
    );
    expect(await bag(added.id)).toEqual(added);
  });
});

describe('setRanks', () => {
  it('rewrites ranks 1..n in the given order', async () => {
    const [a, b, c] = await threeBags();
    await cmd.setRanks([c.id, a.id, b.id]);
    expect([(await bag(c.id)).rank, (await bag(a.id)).rank, (await bag(b.id)).rank]).toEqual([
      1, 2, 3,
    ]);
    expect((await bag(c.id)).updatedAt > c.updatedAt).toBe(true);
  });

  it('rejects anything but every non-finished bag exactly once', async () => {
    const [a, b, c] = await threeBags();
    await expect(cmd.setRanks([a.id, b.id])).rejects.toBeInstanceOf(DataValidationError);
    await expect(cmd.setRanks([a.id, a.id, b.id])).rejects.toBeInstanceOf(DataValidationError);
    await expect(cmd.setRanks([a.id, b.id, newId()])).rejects.toBeInstanceOf(RecordNotFoundError);
    await cmd.finishBag(c.id);
    await expect(cmd.setRanks([a.id, b.id, c.id])).rejects.toBeInstanceOf(DataValidationError);
    expect((await bag(a.id)).rank).toBe(1);
  });
});

describe('logBrewed', () => {
  it('logs the dose and locks the slot', async () => {
    const [a] = await threeBags();
    const planned = await addAssignment({ date: TODAY, bagId: a.id });
    const entry = await cmd.logBrewed(TODAY, 0, a.id);
    expect(entry).toMatchObject({ type: 'brewed', bagId: a.id, date: TODAY, slot: 0, grams: 15 });
    expect(await db.log.get(entry.id)).toEqual(entry);
    const locked = await db.assignments.get(planned.id);
    expect(locked).toMatchObject({ locked: true, bagId: a.id, reason: 'planned' });
    expect(locked!.updatedAt).toBe(entry.at);
    expect((await bag(a.id)).status).toBe('in_rotation');
  });

  it('records the bag actually brewed when it differs from the plan', async () => {
    const [a, b] = await threeBags();
    const planned = await addAssignment({ date: TODAY, bagId: a.id });
    await cmd.logBrewed(TODAY, 0, b.id);
    expect(await db.assignments.get(planned.id)).toMatchObject({
      bagId: b.id,
      locked: true,
      reason: LOCKED_REASON,
    });
  });

  it('finishes the bag when grams reach 0, renumbers ranks and drops its later slots', async () => {
    const small = await cmd.addBag({ name: 'Small', gramsTotal: 30, roastDate: '2026-12-01' });
    const other = await cmd.addBag({ name: 'Other', roastDate: '2026-12-01' });
    const tomorrow = addDays(TODAY, 1);
    const later = await addAssignment({ date: tomorrow, bagId: small.id, locked: true });
    const yesterday = await addAssignment({ date: addDays(TODAY, -1), bagId: small.id });
    await cmd.logBrewed(TODAY, 0, small.id);
    expect((await bag(small.id)).status).toBe('in_rotation');
    const brew = await cmd.logBrewed(TODAY, 1, small.id);
    const finished = await logOf('finished');
    expect(finished).toHaveLength(1);
    expect(finished[0]).toMatchObject({ bagId: small.id, at: brew.at });
    expect(await bag(small.id)).toMatchObject({ status: 'finished' });
    expect((await bag(other.id)).rank).toBe(1);
    expect(await db.assignments.get(later.id)).toBeUndefined();
    expect(await db.assignments.get(yesterday.id)).toBeDefined(); // the past is never touched
  });

  it('rejects a finished bag, a bad slot and an unknown bag', async () => {
    const [a] = await threeBags();
    await cmd.finishBag(a.id);
    await expect(cmd.logBrewed(TODAY, 0, a.id)).rejects.toBeInstanceOf(DataValidationError);
    await expect(cmd.logBrewed(TODAY, -1, a.id)).rejects.toBeInstanceOf(DataValidationError);
    await expect(cmd.logBrewed(TODAY, 0, newId())).rejects.toBeInstanceOf(RecordNotFoundError);
  });

  it('is one transaction: a failure after the log write leaves nothing behind', async () => {
    const [a] = await threeBags();
    const planned = await addAssignment({ date: TODAY, bagId: a.id });
    const before = await db.log.count();
    const broken = createDataCommands({
      db,
      core: createFakeCore({
        gramsLeft: () => {
          throw new Error('core failed');
        },
      }),
      planner,
      now: clock,
    });
    await expect(broken.logBrewed(TODAY, 0, a.id)).rejects.toThrow('core failed');
    expect(await db.log.count()).toBe(before);
    expect((await db.assignments.get(planned.id))?.locked).toBe(false);
  });
});

describe('undoBrewed', () => {
  it('adds an unbrewed entry and refuses to undo twice', async () => {
    const [a] = await threeBags();
    const brew = await cmd.logBrewed(TODAY, 0, a.id);
    await cmd.undoBrewed(brew.id);
    const [undo] = await logOf('unbrewed');
    expect(undo).toMatchObject({ brewedEntryId: brew.id });
    await expect(cmd.undoBrewed(brew.id)).rejects.toBeInstanceOf(DataValidationError);
  });

  it('brings back a bag that only that brew finished, in the place it had', async () => {
    const small = await cmd.addBag({ name: 'Small', gramsTotal: 15, roastDate: '2026-12-01' });
    const other = await cmd.addBag({ name: 'Other', roastDate: '2026-12-01' });
    const brew = await cmd.logBrewed(TODAY, 0, small.id);
    expect((await bag(small.id)).status).toBe('finished');
    expect((await bag(other.id)).rank).toBe(1);
    await cmd.undoBrewed(brew.id);
    expect(await bag(small.id)).toMatchObject({ status: 'in_rotation', rank: 1 });
    expect((await bag(other.id)).rank).toBe(2);
    expect(core.gramsLeft(await bag(small.id), await db.log.toArray())).toBe(15);
  });

  it('puts it back between its neighbours, or last when the finish kept no rank', async () => {
    const [a, b, c] = await threeBags();
    const small = await cmd.addBag({ name: 'Small', gramsTotal: 15, roastDate: '2026-12-01' });
    await cmd.setRanks([a.id, small.id, b.id, c.id]);
    const brew = await cmd.logBrewed(TODAY, 0, small.id);
    await cmd.undoBrewed(brew.id);
    const ranks = async () =>
      (await db.bags.toArray()).sort((x, y) => x.rank - y.rank).map((x) => [x.name, x.rank]);
    expect(await ranks()).toEqual([
      ['A', 1],
      ['Small', 2],
      ['B', 3],
      ['C', 4],
    ]);

    // A finish logged before 24 Dec 2026 has no rank.
    const again = await cmd.logBrewed(TODAY, 0, small.id);
    const finish = (await logOf('finished')).at(-1)!;
    await db.log
      .where('id')
      .equals(finish.id)
      .modify((e) => {
        if (e.type === 'finished') delete e.rank;
      });
    await cmd.undoBrewed(again.id);
    expect((await bag(small.id)).rank).toBe(4);
  });

  it('seals the bag again when the brew that opened it is undone, and only then', async () => {
    const [a] = await threeBags();
    const first = await cmd.logBrewed(TODAY, 0, a.id);
    expect((await bag(a.id)).storage).toBe('open');
    const second = await cmd.logBrewed(TODAY, 1, a.id);
    await cmd.undoBrewed(first.id);
    expect((await bag(a.id)).storage).toBe('open'); // the second brew still stands
    await cmd.undoBrewed(second.id);
    expect((await bag(a.id)).storage).toBe('open'); // the second brew did not open it

    const third = await cmd.addBag({ name: 'D', roastDate: '2026-12-01' });
    const only = await cmd.logBrewed(TODAY, 2, third.id);
    await cmd.undoBrewed(only.id);
    expect((await bag(third.id)).storage).toBe('sealed');
  });

  it('leaves an open or frozen bag as it is when it is brewed from', async () => {
    const [a, b] = await threeBags();
    await cmd.setStorage(a.id, 'open');
    await cmd.setStorage(b.id, 'frozen');
    const before = (await logOf('storage_changed')).length;
    await cmd.logBrewed(TODAY, 0, a.id);
    await cmd.logBrewed(TODAY, 1, b.id);
    expect((await bag(b.id)).storage).toBe('frozen');
    expect(await logOf('storage_changed')).toHaveLength(before);
  });

  it('leaves a bag finished by hand finished', async () => {
    const [a] = await threeBags();
    const brew = await cmd.logBrewed(TODAY, 0, a.id);
    await cmd.finishBag(a.id);
    await cmd.undoBrewed(brew.id);
    expect((await bag(a.id)).status).toBe('finished');
  });

  it('rejects unknown ids and entries that are not brews', async () => {
    const [a] = await threeBags();
    await expect(cmd.undoBrewed(newId())).rejects.toBeInstanceOf(RecordNotFoundError);
    const [added] = (await logOf('bag_added')).filter((e) => 'bagId' in e && e.bagId === a.id);
    await expect(cmd.undoBrewed(added!.id)).rejects.toBeInstanceOf(DataValidationError);
  });
});

describe('swap', () => {
  it('logs the swap and locks the slot to the chosen bag', async () => {
    const [a, b] = await threeBags();
    const planned = await addAssignment({ date: TODAY, bagId: a.id });
    await cmd.swap(TODAY, 0, b.id, 'mood');
    const [entry] = await logOf('swapped');
    expect(entry).toMatchObject({
      date: TODAY,
      slot: 0,
      recommendedBagId: a.id,
      chosenBagId: b.id,
      reason: 'mood',
    });
    expect(await db.assignments.get(planned.id)).toMatchObject({
      bagId: b.id,
      locked: true,
      reason: LOCKED_REASON,
      methodId: planned.methodId,
    });
  });

  it('for ran_out, also finishes the recommended bag', async () => {
    const [a, b, c] = await threeBags();
    await addAssignment({ date: TODAY, bagId: a.id });
    await cmd.swap(TODAY, 0, b.id, 'ran_out');
    expect((await bag(a.id)).status).toBe('finished');
    expect([(await bag(b.id)).rank, (await bag(c.id)).rank]).toEqual([1, 2]);
  });

  it("for no_time, lowers the day's minutes to the chosen bag's method", async () => {
    const [a, b] = await threeBags();
    const { aeroPress } = await methodIds();
    await cmd.updateBag(b.id, { methodIds: [aeroPress] });
    await addAssignment({ date: TODAY, bagId: a.id });
    await cmd.swap(TODAY, 0, b.id, 'no_time');
    const day = await db.dayPlans.where('date').equals(TODAY).first();
    expect(day).toMatchObject({ brewMinutes: 2.5, source: 'manual', busyness: 3 });
    const slot = await db.assignments.where('[date+slot]').equals([TODAY, 0]).first();
    expect(slot).toMatchObject({ bagId: b.id, methodId: aeroPress });
  });

  it("picks a method the chosen bag allows when the planned one doesn't suit it", async () => {
    const [a, b] = await threeBags();
    const { aeroPress } = await methodIds();
    await cmd.updateBag(b.id, { methodIds: [aeroPress] });
    await addAssignment({ date: TODAY, bagId: a.id });
    await cmd.swap(TODAY, 0, b.id);
    const slot = await db.assignments.where('[date+slot]').equals([TODAY, 0]).first();
    expect(slot?.methodId).toBe(aeroPress);
    const [entry] = await logOf('swapped');
    expect(entry && 'reason' in entry).toBe(false);
  });

  it('uses the default method when it fits, else the quickest allowed when none fits', async () => {
    const [a, b, c] = await threeBags();
    const { pourOver, aeroPress } = await methodIds();
    await cmd.updateSettings({ defaultMethodId: aeroPress });
    await addAssignment({ date: TODAY, bagId: a.id, methodId: newId() });
    await cmd.swap(TODAY, 0, b.id);
    const first = await db.assignments.where('[date+slot]').equals([TODAY, 0]).first();
    expect(first?.methodId).toBe(aeroPress);

    // Only Pour-over (12 min) suits bag c, and the day allows 10: nothing fits.
    await cmd.updateBag(c.id, { methodIds: [pourOver] });
    const tomorrow = addDays(TODAY, 1);
    await addAssignment({ date: tomorrow, bagId: a.id, methodId: aeroPress });
    await cmd.swap(tomorrow, 0, c.id, 'mood');
    const second = await db.assignments.where('[date+slot]').equals([tomorrow, 0]).first();
    expect(second?.methodId).toBe(pourOver);
  });

  it('rejects a missing slot, a frozen or finished bag and a bad reason', async () => {
    const [a, b, c] = await threeBags();
    await expect(cmd.swap(TODAY, 0, b.id)).rejects.toBeInstanceOf(RecordNotFoundError);
    await addAssignment({ date: TODAY, bagId: a.id });
    await cmd.setStorage(b.id, 'frozen');
    await expect(cmd.swap(TODAY, 0, b.id)).rejects.toBeInstanceOf(DataValidationError);
    await cmd.finishBag(c.id);
    await expect(cmd.swap(TODAY, 0, c.id)).rejects.toBeInstanceOf(DataValidationError);
    await expect(cmd.swap(TODAY, 0, a.id, 'bored' as never)).rejects.toBeInstanceOf(
      DataValidationError,
    );
    expect(await logOf('swapped')).toHaveLength(0);
  });
});

describe('deleteBag', () => {
  it('removes the bag, everything logged about it and its planned cups, and nothing else', async () => {
    const [a, b, c] = await threeBags();
    await addAssignment({ date: TODAY, bagId: b.id });
    await addAssignment({ date: addDays(TODAY, 1), bagId: b.id });
    const kept = await addAssignment({ date: addDays(TODAY, 2), bagId: a.id });
    const brew = await cmd.logBrewed(TODAY, 0, b.id);
    await cmd.undoBrewed(brew.id);
    await cmd.logBrewed(TODAY, 0, b.id);
    await cmd.rate(b.id, TODAY, 'up');
    await cmd.swap(addDays(TODAY, 1), 0, c.id, 'mood');
    await cmd.swap(addDays(TODAY, 1), 0, b.id, 'mood');
    await cmd.logBrewed(TODAY, 1, a.id);
    await flush();
    const replans = planner.triggers.length;

    await cmd.deleteBag(b.id);
    await flush();
    expect(await db.bags.get(b.id)).toBeUndefined();
    const log = await db.log.toArray();
    expect(JSON.stringify(log)).not.toContain(b.id);
    expect(log.some((e) => e.type === 'unbrewed')).toBe(false);
    expect(log.filter((e) => e.type === 'brewed')).toHaveLength(1);
    expect((await db.assignments.toArray()).map((x) => x.id)).toEqual([kept.id]);
    expect([(await bag(a.id)).rank, (await bag(c.id)).rank]).toEqual([1, 2]);
    expect(planner.triggers.length).toBe(replans + 1);
  });

  it('deletes a finished bag, and rejects an unknown one', async () => {
    const [a] = await threeBags();
    await cmd.finishBag(a.id);
    await cmd.deleteBag(a.id);
    expect(await db.bags.count()).toBe(2);
    await expect(cmd.deleteBag(a.id)).rejects.toBeInstanceOf(RecordNotFoundError);
  });
});

describe('rate, correctGrams and finishBag', () => {
  it('rate logs a rated entry and checks its input', async () => {
    const [a] = await threeBags();
    await cmd.rate(a.id, TODAY, 'up');
    expect(await logOf('rated')).toEqual([
      expect.objectContaining({ bagId: a.id, date: TODAY, thumbs: 'up' }),
    ]);
    await expect(cmd.rate(a.id, TODAY, 'meh' as never)).rejects.toBeInstanceOf(DataValidationError);
    await expect(cmd.rate(newId(), TODAY, 'up')).rejects.toBeInstanceOf(RecordNotFoundError);
  });

  it('correctGrams logs grams_corrected and rejects negative grams', async () => {
    const [a] = await threeBags();
    await cmd.correctGrams(a.id, 120);
    expect(await logOf('grams_corrected')).toEqual([
      expect.objectContaining({ bagId: a.id, gramsLeft: 120 }),
    ]);
    await expect(cmd.correctGrams(a.id, -5)).rejects.toBeInstanceOf(DataValidationError);
    expect(core.gramsLeft(await bag(a.id), await db.log.toArray())).toBe(120);
  });

  it('finishBag logs once, frees the rank and renumbers the rest', async () => {
    const [a, b, c] = await threeBags();
    await cmd.finishBag(b.id);
    await cmd.finishBag(b.id);
    expect(await logOf('finished')).toHaveLength(1);
    expect((await bag(b.id)).status).toBe('finished');
    expect([(await bag(a.id)).rank, (await bag(c.id)).rank]).toEqual([1, 2]);
    await expect(cmd.finishBag(newId())).rejects.toBeInstanceOf(RecordNotFoundError);
  });
});

describe('setStorage', () => {
  it('logs the move and adds the frozen days when the bag leaves the freezer', async () => {
    const [a] = await threeBags();
    await cmd.setStorage(a.id, 'frozen');
    clock.set(new Date(2026, 11, 17, 8, 0)); // three days later
    await cmd.setStorage(a.id, 'open');
    const moves = await logOf('storage_changed');
    expect(moves.map((e) => e.type === 'storage_changed' && [e.from, e.to])).toEqual([
      ['sealed', 'frozen'],
      ['frozen', 'open'],
    ]);
    expect(await bag(a.id)).toMatchObject({ storage: 'open', frozenDays: 3 });
  });

  it('counts from when the bag was added if it started frozen, and ignores no-op moves', async () => {
    const cold = await cmd.addBag({ name: 'Cold', storage: 'frozen' });
    await cmd.setStorage(cold.id, 'frozen');
    expect(await logOf('storage_changed')).toHaveLength(0);
    clock.set(new Date(2026, 11, 24, 8, 0));
    await cmd.setStorage(cold.id, 'sealed');
    expect((await bag(cold.id)).frozenDays).toBe(10);
    await expect(cmd.setStorage(cold.id, 'fridge' as never)).rejects.toBeInstanceOf(
      DataValidationError,
    );
  });
});

describe('setStorage without a log history', () => {
  it('falls back to the bag row when no log entry says when it was frozen', async () => {
    const stamp = toISODateTime(new Date(2026, 11, 10, 9, 0));
    await db.bags.add({
      id: 'imported-bag',
      createdAt: stamp,
      updatedAt: stamp,
      name: 'Imported',
      gramsTotal: 250,
      doseGrams: 15,
      rank: 1,
      methodIds: [],
      freshness: core.defaultCurve(),
      storage: 'frozen',
      frozenDays: 2,
      status: 'in_rotation',
    });
    await cmd.setStorage('imported-bag', 'open');
    expect((await bag('imported-bag')).frozenDays).toBe(6);
  });
});

describe('setDayPlan and setLock', () => {
  it('creates a manual day plan from the defaults, then updates it', async () => {
    await cmd.setDayPlan(TODAY, { busyness: 5 });
    const first = await db.dayPlans.where('date').equals(TODAY).first();
    expect(first).toMatchObject({
      busyness: 5,
      important: false,
      brewMinutes: 10,
      source: 'manual',
    });
    expect(first!.id).toMatch(UUID);
    await cmd.setDayPlan(TODAY, { important: true, brewMinutes: 4 });
    const second = await db.dayPlans.where('date').equals(TODAY).first();
    expect(second).toMatchObject({ id: first!.id, busyness: 5, important: true, brewMinutes: 4 });
    expect(second!.updatedAt > first!.updatedAt).toBe(true);
    expect(await db.dayPlans.count()).toBe(1);
  });

  it('rejects busyness outside 1 to 5, negative minutes and bad dates', async () => {
    for (const busyness of [0, 6, 2.5]) {
      await expect(cmd.setDayPlan(TODAY, { busyness: busyness as 1 })).rejects.toBeInstanceOf(
        DataValidationError,
      );
    }
    await expect(cmd.setDayPlan(TODAY, { brewMinutes: -1 })).rejects.toBeInstanceOf(
      DataValidationError,
    );
    await expect(cmd.setDayPlan('14/12/2026', {})).rejects.toBeInstanceOf(DataValidationError);
    expect(await db.dayPlans.count()).toBe(0);
  });

  it('setLock locks and unlocks a slot', async () => {
    const [a] = await threeBags();
    const planned = await addAssignment({ date: TODAY, bagId: a.id });
    await cmd.setLock(TODAY, 0, true);
    expect((await db.assignments.get(planned.id))?.locked).toBe(true);
    await cmd.setLock(TODAY, 0, false);
    expect((await db.assignments.get(planned.id))?.locked).toBe(false);
    await expect(cmd.setLock(TODAY, 1, true)).rejects.toBeInstanceOf(RecordNotFoundError);
  });
});

describe('updateSettings and upsertMethod', () => {
  it('patches the settings row and checks the values', async () => {
    const before = (await db.settings.toCollection().first())!;
    const { aeroPress } = await methodIds();
    await cmd.updateSettings({ cupsPerDay: 2, onboardingDone: true, defaultMethodId: aeroPress });
    const after = (await db.settings.toCollection().first())!;
    expect(after).toMatchObject({ id: before.id, cupsPerDay: 2, onboardingDone: true });
    expect(after.updatedAt > before.updatedAt).toBe(true);
    await expect(cmd.updateSettings({ cupsPerDay: 4 })).rejects.toBeInstanceOf(DataValidationError);
    await expect(cmd.updateSettings({ varietyWeight: 1.5 })).rejects.toBeInstanceOf(
      DataValidationError,
    );
    for (const bad of [
      { planDays: 0 },
      { maxBagsInRotation: 0 },
      { noRepeatGap: -1 },
      { defaultBrewMinutes: 0 },
      { defaultDoseGrams: -15 },
      { onboardingDone: 'yes' as never },
    ]) {
      await expect(cmd.updateSettings(bad)).rejects.toBeInstanceOf(DataValidationError);
    }
    await cmd.updateSettings({
      planDays: 14,
      maxBagsInRotation: 8,
      noRepeatGap: 2,
      varietyWeight: 0.5,
      defaultBrewMinutes: 8,
      defaultDoseGrams: 16,
    });
    expect(await db.settings.toCollection().first()).toMatchObject({
      planDays: 14,
      maxBagsInRotation: 8,
      noRepeatGap: 2,
      varietyWeight: 0.5,
      defaultBrewMinutes: 8,
      defaultDoseGrams: 16,
    });
    await expect(cmd.updateSettings({ defaultMethodId: newId() })).rejects.toBeInstanceOf(
      RecordNotFoundError,
    );
    expect(await db.settings.count()).toBe(1);
  });

  it('creates the settings row if it is somehow missing', async () => {
    await db.settings.clear();
    await cmd.updateSettings({ planDays: 14 });
    expect(await db.settings.toArray()).toEqual([
      expect.objectContaining({ planDays: 14, cupsPerDay: 1 }),
    ]);
  });

  it('upsertMethod creates, then updates in place', async () => {
    const created = await cmd.upsertMethod({ name: 'Espresso', minutes: 3 });
    expect(created.id).toMatch(UUID);
    const updated = await cmd.upsertMethod({ id: created.id, name: 'Espresso', minutes: 4 });
    expect(updated).toMatchObject({ id: created.id, minutes: 4, createdAt: created.createdAt });
    expect(updated.updatedAt > created.updatedAt).toBe(true);
    expect(await db.methods.get(created.id)).toEqual(updated);
    await expect(cmd.upsertMethod({ name: 'X', minutes: 0 })).rejects.toBeInstanceOf(
      DataValidationError,
    );
    await expect(cmd.upsertMethod({ id: newId(), name: 'X', minutes: 2 })).rejects.toBeInstanceOf(
      RecordNotFoundError,
    );
  });
});

describe('rules for every command (brief 3.4)', () => {
  it('never updates or deletes a log row', async () => {
    const changed = vi.fn();
    db.log.hook('updating', changed);
    db.log.hook('deleting', changed);
    const [a, b] = await threeBags();
    await addAssignment({ date: TODAY, bagId: a.id });
    const brew = await cmd.logBrewed(TODAY, 0, a.id);
    await cmd.undoBrewed(brew.id);
    await cmd.rate(a.id, TODAY, 'down');
    await cmd.correctGrams(a.id, 50);
    await cmd.setStorage(b.id, 'frozen');
    await cmd.setStorage(b.id, 'open');
    await addAssignment({ date: addDays(TODAY, 1), bagId: a.id });
    await cmd.swap(addDays(TODAY, 1), 0, b.id, 'ran_out');
    await cmd.finishBag(b.id);
    expect(changed).not.toHaveBeenCalled();
    for (const entry of await db.log.toArray()) {
      expect(entry.createdAt).toBe(entry.updatedAt);
      expect(entry.id).toMatch(UUID);
    }
  });

  it('asks for a replan after each successful write, not after a rejected one', async () => {
    const [a] = await threeBags();
    await cmd.rate(a.id, TODAY, 'up');
    await expect(cmd.rate(a.id, 'nope', 'up')).rejects.toThrow();
    await flush();
    expect(planner.triggers).toEqual(Array(4).fill('data_changed'));
  });

  it('a failing replan does not fail the command', async () => {
    const onReplanError = vi.fn();
    const failing = createDataCommands({
      db,
      core,
      planner: { replan: () => Promise.reject(new Error('plan failed')) },
      now: clock,
      onReplanError,
    });
    await expect(failing.addBag({ name: 'A' })).resolves.toMatchObject({ name: 'A' });
    await flush();
    expect(onReplanError).toHaveBeenCalledWith(expect.objectContaining({ message: 'plan failed' }));
  });
});

describe('requestPersistentStorage', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('returns false when the Storage API is missing', async () => {
    vi.stubGlobal('navigator', {});
    expect(await cmd.requestPersistentStorage()).toBe(false);
  });

  it("returns the browser's answer, and false if persist() throws", async () => {
    vi.stubGlobal('navigator', { storage: { persist: () => Promise.resolve(true) } });
    expect(await cmd.requestPersistentStorage()).toBe(true);
    vi.stubGlobal('navigator', { storage: { persist: () => Promise.reject(new Error('no')) } });
    expect(await cmd.requestPersistentStorage()).toBe(false);
  });
});
