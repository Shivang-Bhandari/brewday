/** Action log. Append-only: this module adds rows and never updates or deletes one. */
import type { LogEntry } from '../../contracts';
import { timeOf } from '../clock';
import type { BrewdayDB } from '../db';

/** Order of `at` as a point in time (offsets may differ), then id for ties. */
export function compareLog(a: LogEntry, b: LogEntry): number {
  return timeOf(a.at) - timeOf(b.at) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

export async function appendLog<T extends LogEntry>(db: BrewdayDB, entry: T): Promise<T> {
  await db.log.add(entry);
  return entry;
}

export async function allLog(db: BrewdayDB): Promise<LogEntry[]> {
  return (await db.log.toArray()).sort(compareLog);
}
