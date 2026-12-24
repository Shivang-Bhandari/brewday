import { afterEach, describe, expect, it } from 'vitest';

import { Dexie } from 'dexie';

import { newId } from '../contracts';
import { bags6, dayPlans6 } from '../fixtures';
import { BrewdayDB, SCHEMA_V1 } from './db';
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

describe('Dexie schema', () => {
  it('has the six wave 0 tables plus planMeta (wave 1 brief 3.3)', async () => {
    const db = track(new BrewdayDB(`schema-${newId()}`));
    await db.open();
    expect(db.verno).toBe(2);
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

describe('upgrade from version 1: new starter brew times', () => {
  const OLD = '2026-12-14T08:00:00.000+05:30';

  /** A phone that installed the app at version 1, with these methods. */
  async function installedV1(methods: Array<[name: string, minutes: number]>): Promise<string> {
    const name = `v1-${newId()}`;
    const v1 = new Dexie(name);
    v1.version(1).stores(SCHEMA_V1);
    await v1.table('methods').bulkAdd(
      methods.map(([m, minutes]) => ({
        id: newId(),
        createdAt: OLD,
        updatedAt: OLD,
        name: m,
        minutes,
      })),
    );
    await v1.table('settings').add({
      ...DEFAULT_SETTINGS,
      id: newId(),
      createdAt: OLD,
      updatedAt: OLD,
      defaultBrewMinutes: 5,
      onboardingDone: true,
    });
    await v1.table('bags').bulkAdd(bags6);
    v1.close();
    return name;
  }

  const timesIn = async (db: BrewdayDB) =>
    Object.fromEntries((await db.methods.toArray()).map((m) => [m.name, m.minutes]));

  it('moves untouched starter methods and leaves everything else alone', async () => {
    const name = await installedV1([
      ['Pour-over', 12],
      ['AeroPress', 5],
      ['Moka pot', 5],
    ]);
    const db = track(new BrewdayDB(name, { now: () => TEST_NOW }));
    expect(await timesIn(db)).toEqual({ 'Pour-over': 3.5, AeroPress: 2.5, 'Moka pot': 5 });
    const aeroPress = await db.methods.filter((m) => m.name === 'AeroPress').first();
    expect(aeroPress?.createdAt).toBe(OLD);
    expect(aeroPress?.updatedAt).not.toBe(OLD);
    expect(await db.settings.toArray()).toMatchObject([
      { defaultBrewMinutes: 5, onboardingDone: true, updatedAt: OLD },
    ]);
    expect(await db.bags.count()).toBe(6);
  });

  it('keeps a time or a name someone chose', async () => {
    const name = await installedV1([
      ['V60', 12],
      ['AeroPress', 6],
    ]);
    const db = track(new BrewdayDB(name));
    expect(await timesIn(db)).toEqual({ V60: 12, AeroPress: 6 });
  });

  it('runs once: setting 5 minutes again after the upgrade is kept', async () => {
    const name = await installedV1([['AeroPress', 5]]);
    const first = track(new BrewdayDB(name));
    await first.methods.toCollection().modify({ minutes: 5 });
    first.close();
    expect(await timesIn(track(new BrewdayDB(name)))).toEqual({ AeroPress: 5 });
  });
});

describe('seed on first open (wave 1 brief 3.8)', () => {
  it('writes default settings and Pour-over 3:30 / AeroPress 2:30 before the first query', async () => {
    const db = track(new BrewdayDB(`seed-${newId()}`, { now: () => TEST_NOW }));
    const settings = await db.settings.toArray();
    expect(settings).toHaveLength(1);
    expect(settings[0]).toMatchObject({ ...DEFAULT_SETTINGS, onboardingDone: false });
    expect(settings[0]?.id).toMatch(/^[0-9a-f-]{36}$/);
    const methods = (await db.methods.toArray()).map((m) => [m.name, m.minutes]).sort();
    expect(methods).toEqual([
      ['AeroPress', 2.5],
      ['Pour-over', 3.5],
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
