import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { createDataCommands } from './commands';
import type { BrewdayDB } from './db';
import { EXPORT_FORMAT, type ExportFile } from './export';
import { createPlannerService } from './planner';
import { createFakeCore } from './testing/fakeCore';
import { makeTestDb, steppingClock, TEST_NOW } from './testing/testDb';

let db: BrewdayDB;

beforeEach(() => {
  db = makeTestDb();
});

afterEach(async () => {
  await db.delete();
});

describe('exportAll', () => {
  it('round-trips every table and carries the format and version', async () => {
    const core = createFakeCore();
    const planner = createPlannerService(core, db, { now: () => TEST_NOW, debounceMs: 60_000 });
    const cmd = createDataCommands({
      db,
      core,
      planner,
      now: steppingClock(),
      onReplanError: () => {},
    });
    const a = await cmd.addBag({ name: 'A', roastDate: '2026-12-01' });
    await cmd.addBag({ name: 'B', roastDate: '2026-12-01' });
    await cmd.setDayPlan('2026-12-17', { busyness: 5, important: true });
    await planner.replan('manual');
    await cmd.logBrewed('2026-12-14', 0, a.id);

    const blob = await cmd.exportAll();
    expect(blob.type).toBe('application/json');
    const parsed = JSON.parse(await blob.text()) as ExportFile;

    expect(parsed.format).toBe(EXPORT_FORMAT);
    expect(parsed.format).toBe('coffee-export');
    expect(parsed.version).toBe(1);
    expect(parsed.exportedAt).toMatch(
      /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}[+-]\d{2}:\d{2}$/,
    );
    expect(Object.keys(parsed.tables).sort()).toEqual(db.tables.map((t) => t.name).sort());
    for (const table of db.tables) {
      const rows = await table.toArray();
      expect(rows.length).toBeGreaterThan(0);
      expect(parsed.tables[table.name as keyof ExportFile['tables']]).toEqual(rows);
    }
  });
});
