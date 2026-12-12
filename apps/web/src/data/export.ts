/** exportAll (wave 1 brief section 3.5): every table as one versioned JSON blob. */
import type {
  Assignment,
  Bag,
  BrewMethod,
  DayPlan,
  ISODateTime,
  LogEntry,
  Settings,
} from '../contracts';
import { toISODateTime, type Clock } from './clock';
import type { BrewdayDB, PlanMeta } from './db';

export const EXPORT_FORMAT = 'coffee-export';
export const EXPORT_VERSION = 1;

export interface ExportFile {
  format: typeof EXPORT_FORMAT;
  version: typeof EXPORT_VERSION;
  exportedAt: ISODateTime;
  tables: {
    bags: Bag[];
    methods: BrewMethod[];
    dayPlans: DayPlan[];
    assignments: Assignment[];
    log: LogEntry[];
    settings: Settings[];
    planMeta: PlanMeta[];
  };
}

/** Reads every table in one read-only transaction, so the snapshot is consistent. */
export async function readExport(db: BrewdayDB, now: Clock): Promise<ExportFile> {
  const tables = await db.transaction('r', db.tables, async () => ({
    bags: await db.bags.toArray(),
    methods: await db.methods.toArray(),
    dayPlans: await db.dayPlans.toArray(),
    assignments: await db.assignments.toArray(),
    log: await db.log.toArray(),
    settings: await db.settings.toArray(),
    planMeta: await db.planMeta.toArray(),
  }));
  return {
    format: EXPORT_FORMAT,
    version: EXPORT_VERSION,
    exportedAt: toISODateTime(now()),
    tables,
  };
}

export async function exportAll(db: BrewdayDB, now: Clock): Promise<Blob> {
  const file = await readExport(db, now);
  return new Blob([JSON.stringify(file)], { type: 'application/json' });
}
