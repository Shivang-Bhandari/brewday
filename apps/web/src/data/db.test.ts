import { afterEach, describe, expect, it } from 'vitest';

import { bags6, dayPlans6 } from '../fixtures';
import { BrewdayDB } from './db';

let db: BrewdayDB | undefined;

afterEach(async () => {
  await db?.delete();
  db = undefined;
});

describe('Dexie schema v1', () => {
  it('has the six tables and indexes from brief section 8', async () => {
    db = new BrewdayDB(`schema-${crypto.randomUUID()}`);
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
    });
  });

  it('stores fixture records and enforces one day plan per date', async () => {
    db = new BrewdayDB(`fixtures-${crypto.randomUUID()}`);
    await db.bags.bulkAdd(bags6);
    expect(await db.bags.count()).toBe(6);
    const first = dayPlans6[0];
    if (!first) throw new Error('fixture missing');
    await db.dayPlans.add(first);
    await expect(db.dayPlans.add({ ...first, id: crypto.randomUUID() })).rejects.toThrow();
  });
});
