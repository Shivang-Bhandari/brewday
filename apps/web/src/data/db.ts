/**
 * Dexie database (wave 0 brief section 8, plus the planMeta table from wave 1 brief
 * section 3.3, added before version 1 shipped). Version 2 has the same tables; its upgrade
 * moves the starter brew methods to their new times.
 *
 * Version 1 is frozen from wave 1 on: any schema change needs a new version with an
 * upgrade function and a test that opens a version 1 database and upgrades it.
 * This folder is the only code that may import dexie.
 */
import { Dexie, type EntityTable } from 'dexie';

import type {
  Assignment,
  Bag,
  BrewMethod,
  DayPlan,
  ISODateTime,
  LogEntry,
  PlanWarning,
  Settings,
} from '../contracts';
import { systemClock, toISODateTime, type Clock } from './clock';
import { DEFAULT_METHODS } from './defaults';
import { seedIfEmpty } from './seed';

export const DB_NAME = 'brewday';

/** The id of the one planMeta row. */
export const PLAN_META_ID = 'latest';

/** What the latest plan said beyond its slots, so useWarnings() can be a live query. */
export interface PlanMeta {
  id: typeof PLAN_META_ID;
  warnings: PlanWarning[];
  score: number;
  generatedAt: ISODateTime;
}

export const SCHEMA_V1 = {
  bags: 'id, status, rank, updatedAt',
  methods: 'id, updatedAt',
  dayPlans: 'id, &date, updatedAt',
  assignments: 'id, [date+slot], date, bagId, updatedAt',
  log: 'id, at, type, bagId, date',
  settings: 'id',
  planMeta: 'id',
} as const;

/**
 * The times the starter methods had before version 2. Only a method that still has its
 * starter name and this time moves: one that was renamed or given its own time is kept.
 */
const V1_METHOD_MINUTES: Readonly<Record<string, number>> = { 'Pour-over': 12, AeroPress: 5 };

export interface BrewdayDBOptions {
  /** Write default settings and methods on first open. Default true. */
  seed?: boolean;
  /** Clock for the seed's timestamps. Default: the system clock. */
  now?: Clock;
}

export class BrewdayDB extends Dexie {
  bags!: EntityTable<Bag, 'id'>;
  methods!: EntityTable<BrewMethod, 'id'>;
  dayPlans!: EntityTable<DayPlan, 'id'>;
  assignments!: EntityTable<Assignment, 'id'>;
  log!: EntityTable<LogEntry, 'id'>;
  settings!: EntityTable<Settings, 'id'>;
  planMeta!: EntityTable<PlanMeta, 'id'>;

  constructor(name: string = DB_NAME, options: BrewdayDBOptions = {}) {
    super(name);
    const now = options.now ?? systemClock;
    this.version(1).stores(SCHEMA_V1);
    this.version(2)
      .stores({})
      .upgrade(async (tx) => {
        const updatedAt = toISODateTime(now());
        await tx
          .table<BrewMethod, string>('methods')
          .toCollection()
          .modify((m) => {
            const starter = DEFAULT_METHODS.find((d) => d.name === m.name);
            if (!starter || m.minutes !== V1_METHOD_MINUTES[m.name]) return;
            m.minutes = starter.minutes;
            m.updatedAt = updatedAt;
          });
      });
    if (options.seed !== false) {
      // Sticky: runs on every open, before any other query. Idempotent.
      this.on('ready', (vipDb) => seedIfEmpty(vipDb, now), true);
    }
  }
}

/** Opens lazily on first query. Tests create their own BrewdayDB with a unique name. */
export const db = new BrewdayDB();
