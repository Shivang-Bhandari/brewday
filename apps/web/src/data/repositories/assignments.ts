import { Dexie } from 'dexie';

import type { Assignment, ISODate } from '../../contracts';
import type { BrewdayDB } from '../db';

export function slotKey(a: { date: ISODate; slot: number }): string {
  return `${a.date}#${a.slot}`;
}

export function getAssignment(
  db: BrewdayDB,
  date: ISODate,
  slot: number,
): Promise<Assignment | undefined> {
  return db.assignments.where('[date+slot]').equals([date, slot]).first();
}

/** Assignments from `from` to `to`, both included, ordered by date then slot. */
export function assignmentsBetween(
  db: BrewdayDB,
  from: ISODate,
  to: ISODate,
): Promise<Assignment[]> {
  return db.assignments
    .where('[date+slot]')
    .between([from, Dexie.minKey], [to, Dexie.maxKey], true, true)
    .toArray();
}

/** Every assignment on or after `from`. */
export function assignmentsFrom(db: BrewdayDB, from: ISODate): Promise<Assignment[]> {
  return db.assignments.where('date').aboveOrEqual(from).toArray();
}
