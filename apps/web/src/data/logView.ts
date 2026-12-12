/** Pure helpers that read the action log. No Dexie, no React. */
import type { Bag, BagState, CoreApi, Id, ISODate, LogEntry } from '../contracts';

/**
 * The entries core.gramsLeft needs for each bag: entries that name the bag, plus each
 * `unbrewed` entry filed under the bag of the brew it undoes. Keeps log order.
 */
export function groupLogByBag(log: readonly LogEntry[]): Map<Id, LogEntry[]> {
  const byId = new Map(log.map((e) => [e.id, e]));
  const out = new Map<Id, LogEntry[]>();
  const push = (bagId: Id, e: LogEntry) => {
    const list = out.get(bagId);
    if (list) list.push(e);
    else out.set(bagId, [e]);
  };
  for (const e of log) {
    if ('bagId' in e) push(e.bagId, e);
    else if (e.type === 'unbrewed') {
      const brewed = byId.get(e.brewedEntryId);
      if (brewed && brewed.type === 'brewed') push(brewed.bagId, e);
    }
  }
  return out;
}

/** Everything in the log about one bag, swaps included (as recommended or chosen). */
export function entriesForBag(log: readonly LogEntry[], bagId: Id): LogEntry[] {
  const brewedIds = new Set(
    log.filter((e) => e.type === 'brewed' && e.bagId === bagId).map((e) => e.id),
  );
  return log.filter((e) => {
    switch (e.type) {
      case 'unbrewed':
        return brewedIds.has(e.brewedEntryId);
      case 'swapped':
        return e.recommendedBagId === bagId || e.chosenBagId === bagId;
      default:
        return e.bagId === bagId;
    }
  });
}

/** Brewed entries that have not been undone. */
export function liveBrews(log: readonly LogEntry[]): Extract<LogEntry, { type: 'brewed' }>[] {
  const undone = new Set(log.flatMap((e) => (e.type === 'unbrewed' ? [e.brewedEntryId] : [])));
  return log.filter(
    (e): e is Extract<LogEntry, { type: 'brewed' }> => e.type === 'brewed' && !undone.has(e.id),
  );
}

/**
 * A bag with what is left of it. dosesLeft is floor(gramsLeft / doseGrams), as in wave 1
 * brief section 2.4; CoreApi does not expose dosesLeft, so it is computed here.
 */
export function toBagState(
  core: CoreApi,
  bag: Bag,
  bagLog: readonly LogEntry[],
  today: ISODate,
): BagState {
  const gramsLeft = Math.max(0, core.gramsLeft(bag, [...bagLog]));
  const dosesLeft = bag.doseGrams > 0 ? Math.floor(gramsLeft / bag.doseGrams) : 0;
  return { bag, gramsLeft, dosesLeft, ageDays: core.ageDays(bag, today) };
}
