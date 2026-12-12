/** Bags table. Plain async functions; inside db.transaction() they join that transaction. */
import type { Bag, BagStatus, Id, ISODateTime } from '../../contracts';
import type { BrewdayDB } from '../db';
import { RecordNotFoundError } from '../errors';

export const ACTIVE_STATUSES: BagStatus[] = ['resting', 'in_rotation'];

/** Non-finished first, then by rank, then id, so the order never depends on insertion. */
export function compareBags(a: Bag, b: Bag): number {
  const fa = a.status === 'finished' ? 1 : 0;
  const fb = b.status === 'finished' ? 1 : 0;
  return fa - fb || a.rank - b.rank || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

export async function requireBag(db: BrewdayDB, id: Id): Promise<Bag> {
  const bag = await db.bags.get(id);
  if (!bag) throw new RecordNotFoundError('bag', id);
  return bag;
}

export async function listBags(db: BrewdayDB, statuses?: readonly BagStatus[]): Promise<Bag[]> {
  const rows =
    statuses && statuses.length > 0
      ? await db.bags
          .where('status')
          .anyOf([...statuses])
          .toArray()
      : await db.bags.toArray();
  return rows.sort(compareBags);
}

/** Bags that are not finished, ordered by rank. */
export function activeBags(db: BrewdayDB): Promise<Bag[]> {
  return listBags(db, ACTIVE_STATUSES);
}

export async function nextRank(db: BrewdayDB): Promise<number> {
  const active = await activeBags(db);
  return active.reduce((max, b) => Math.max(max, b.rank), 0) + 1;
}

/** Renumbers non-finished bags 1..n, keeping their order. Touches only bags whose rank changes. */
export async function renumberActive(db: BrewdayDB, stamp: ISODateTime): Promise<void> {
  const active = await activeBags(db);
  for (const [i, bag] of active.entries()) {
    if (bag.rank !== i + 1) await db.bags.update(bag.id, { rank: i + 1, updatedAt: stamp });
  }
}
