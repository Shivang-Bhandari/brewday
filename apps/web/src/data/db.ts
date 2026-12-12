/**
 * Dexie database, schema version 1 (wave 0 brief section 8). Skeleton only.
 * Wave 1, package 3 fills in the logic. Any later schema change needs a new
 * db.version(n) with an upgrade function; never edit version 1 after it ships.
 * This folder is the only code that may import dexie.
 */
import { Dexie, type EntityTable } from 'dexie';
import type { Assignment, Bag, BrewMethod, DayPlan, LogEntry, Settings } from '../contracts';

export const DB_NAME = 'brewday';

export class BrewdayDB extends Dexie {
  bags!: EntityTable<Bag, 'id'>;
  methods!: EntityTable<BrewMethod, 'id'>;
  dayPlans!: EntityTable<DayPlan, 'id'>;
  assignments!: EntityTable<Assignment, 'id'>;
  log!: EntityTable<LogEntry, 'id'>;
  settings!: EntityTable<Settings, 'id'>;

  constructor(name: string = DB_NAME) {
    super(name);
    this.version(1).stores({
      bags: 'id, status, rank, updatedAt',
      methods: 'id, updatedAt',
      dayPlans: 'id, &date, updatedAt',
      assignments: 'id, [date+slot], date, bagId, updatedAt',
      log: 'id, at, type, bagId, date',
      settings: 'id',
    });
  }
}

/** Opens lazily on first query. Tests create their own BrewdayDB with a unique name. */
export const db = new BrewdayDB();
