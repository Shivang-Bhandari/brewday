/**
 * Action log. Append-only: rows are added and never updated. Only deleteEntriesOf removes any,
 * together with the bag they are about.
 */
import type { Id, LogEntry } from '../../contracts';
import { timeOf } from '../clock';
import type { BrewdayDB } from '../db';
import { entriesForBag } from '../logView';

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

/** Removes every entry about one bag, swaps to or from it included. For deleteBag only. */
export async function deleteEntriesOf(db: BrewdayDB, bagId: Id): Promise<void> {
  await db.log.bulkDelete(entriesForBag(await allLog(db), bagId).map((e) => e.id));
}
