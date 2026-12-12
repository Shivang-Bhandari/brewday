import { afterEach, describe, expect, it } from 'vitest';

import { newId } from '../contracts';
import { bags6, dayPlans6 } from '../fixtures';
import { BrewdayDB } from './db';
import { DEFAULT_SETTINGS } from './defaults';
import { seedIfEmpty } from './seed';
import { TEST_NOW } from './testing/testDb';

const open: BrewdayDB[] = [];

function track(db: BrewdayDB): BrewdayDB {
  open.push(db);
  return db;
}

afterEach(async () => {
  for (const db of open.splice(0)) await db.delete();
});

describe('Dexie schema v1', () => {
  it('has the six wave 0 tables plus planMeta (wave 1 brief 3.3)', async () => {
    const db = track(new BrewdayDB(`schema-${newId()}`));
    await db.open();
    expect(db.verno).toBe(1);
    const schema = Object.fromEntries(
      db.tables.map((t) => [
        t.name,
        [t.schema.primKey.src, ...t.schema.indexes.map((i) => i.src)].join(', '),
      ]),
    );
    expect(schema).toEqual({
      bags: 'id, status, rank, updatedAt',
      methods: 'id, updatedAt',
      dayPlans: 'id, &date, updatedAt',
      assignments: 'id, [date+slot], date, bagId, updatedAt',
      log: 'id, at, type, bagId, date',
      settings: 'id',
      planMeta: 'id',
    });
  });

  it('stores fixture records and enforces one day plan per date', async () => {
    const db = track(new BrewdayDB(`fixtures-${newId()}`));
    await db.bags.bulkAdd(bags6);
    expect(await db.bags.count()).toBe(6);
    const first = dayPlans6[0];
    if (!first) throw new Error('fixture missing');
    await db.dayPlans.add(first);
    await expect(db.dayPlans.add({ ...first, id: newId() })).rejects.toThrow();
  });
});

describe('seed on first open (wave 1 brief 3.8)', () => {
  it('writes default settings and Pour-over 12 / AeroPress 5 before the first query', async () => {
    const db = track(new BrewdayDB(`seed-${newId()}`, { now: () => TEST_NOW }));
    const settings = await db.settings.toArray();
    expect(settings).toHaveLength(1);
    expect(settings[0]).toMatchObject({ ...DEFAULT_SETTINGS, onboardingDone: false });
    expect(settings[0]?.id).toMatch(/^[0-9a-f-]{36}$/);
    const methods = (await db.methods.toArray()).map((m) => [m.name, m.minutes]).sort();
    expect(methods).toEqual([
      ['AeroPress', 5],
      ['Pour-over', 12],
    ]);
  });

  it('runs once: reopening does not add rows, and an edited row is kept', async () => {
    const name = `seed-once-${newId()}`;
    const first = track(new BrewdayDB(name));
    const row = await first.settings.toCollection().first();
    await first.settings.update(row!.id, { onboardingDone: true });
    first.close();
    const second = track(new BrewdayDB(name));
    expect(await second.settings.count()).toBe(1);
    expect(await second.methods.count()).toBe(2);
    expect((await second.settings.toCollection().first())?.onboardingDone).toBe(true);
  });

  it('is safe when two tabs open the same database at the same time', async () => {
    const name = `seed-race-${newId()}`;
    const a = track(new BrewdayDB(name));
    const b = track(new BrewdayDB(name));
    await Promise.all([a.open(), b.open()]);
    // Both seeds ran; the second found the first's row inside its own transaction.
    expect(await seedIfEmpty(a, () => TEST_NOW)).toBe(false);
    expect(await a.settings.count()).toBe(1);
    expect(await b.methods.count()).toBe(2);
  });

  it('can be turned off for tests that load fixtures', async () => {
    const db = track(new BrewdayDB(`no-seed-${newId()}`, { seed: false }));
    expect(await db.settings.count()).toBe(0);
    expect(await db.methods.count()).toBe(0);
  });
});
