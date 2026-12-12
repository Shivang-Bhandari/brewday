/** Stock: grams and doses left in a bag, derived from the action log (wave 1 brief section 2.4). */
import type { Bag, BagState, ISODate, LogEntry } from '../contracts';
import { ageDays } from './freshness';

type BrewedEntry = Extract<LogEntry, { type: 'brewed' }>;

/** Orders log entries by the instant in `at` (offsets respected), then by id. */
function compareEntries(a: LogEntry, b: LogEntry): number {
  const ta = Date.parse(a.at);
  const tb = Date.parse(b.at);
  if (!Number.isNaN(ta) && !Number.isNaN(tb) && ta !== tb) return ta - tb;
  if (Number.isNaN(ta) || Number.isNaN(tb)) {
    if (a.at !== b.at) return a.at < b.at ? -1 : 1;
  }
  if (a.id === b.id) return 0;
  return a.id < b.id ? -1 : 1;
}

/**
 * Grams left in a bag. Starts at gramsTotal and walks this bag's entries in order of `at`, then `id`:
 * brewed subtracts, unbrewed adds back the brew it names (once, and only after that brew),
 * grams_corrected sets the value, finished sets 0 (only while the bag is still finished).
 * The result is clamped at 0.
 */
export function gramsLeft(bag: Bag, log: readonly LogEntry[]): number {
  const brewedIds = new Set<string>();
  for (const e of log) if (e.type === 'brewed' && e.bagId === bag.id) brewedIds.add(e.id);

  const mine = log.filter((e) =>
    e.type === 'unbrewed' ? brewedIds.has(e.brewedEntryId) : 'bagId' in e && e.bagId === bag.id,
  );
  mine.sort(compareEntries);

  let grams = bag.gramsTotal;
  const applied = new Map<string, BrewedEntry>();
  const undone = new Set<string>();
  for (const e of mine) {
    switch (e.type) {
      case 'brewed':
        grams -= e.grams;
        applied.set(e.id, e);
        break;
      case 'unbrewed': {
        const brewed = applied.get(e.brewedEntryId);
        if (brewed && !undone.has(brewed.id)) {
          grams += brewed.grams;
          undone.add(brewed.id);
        }
        break;
      }
      case 'grams_corrected':
        grams = e.gramsLeft;
        break;
      case 'finished':
        // A bag that is not finished had its finish taken back (undoing the brew that emptied
        // it). Its finished entries then no longer count. Without this, the result hung on
        // whether the auto-finish sorted before or after its brew, which share an `at`.
        if (bag.status === 'finished') grams = 0;
        break;
      default:
        break;
    }
  }
  return Math.max(0, grams);
}

/** Whole doses left: floor(gramsLeft / doseGrams). 0 when the dose is not positive. */
export function dosesLeft(bag: Bag, grams: number): number {
  if (!(bag.doseGrams > 0) || !(grams > 0)) return 0;
  // The small epsilon keeps 45 / 15 from landing on 2.9999999 after float arithmetic.
  return Math.floor(grams / bag.doseGrams + 1e-9);
}

/** A bag with its grams and doses left and its age today, as the planner takes it. */
export function bagState(bag: Bag, log: readonly LogEntry[], today: ISODate): BagState {
  const grams = gramsLeft(bag, log);
  return { bag, gramsLeft: grams, dosesLeft: dosesLeft(bag, grams), ageDays: ageDays(bag, today) };
}
