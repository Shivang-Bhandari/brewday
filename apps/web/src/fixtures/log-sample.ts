import { addDays } from '../contracts';
import type { Id, ISODate, LogEntry } from '../contracts';
import { fixtureId } from './ids';
import { bags6 } from './rotation6';

/*
 * Two weeks of history for rotation6: 2026-11-30 to 2026-12-13, one cup a day.
 * Built once at import time from fixed inputs, so every run gets the same entries and ids.
 * Includes one undo, two swaps and four ratings.
 */

const START: ISODate = '2026-11-30';
const [b1, b2, b3, b4, , b6] = bags6.map((b) => b.id) as [Id, Id, Id, Id, Id, Id];

// Which bag was brewed each day. Bags 2 and 5 are still resting, so they never appear.
const brewedBag: Id[] = [b1, b3, b6, b1, b3, b4, b1, b6, b3, b1, b4, b6, b1, b3];

let seq = 1000;
function next(): Id {
  seq += 1;
  return fixtureId(seq);
}
function at(date: ISODate, hhmm: string): string {
  return `${date}T${hhmm}:00+05:30`;
}

function build(): LogEntry[] {
  const out: LogEntry[] = [];
  for (const [n, bagId] of [[1, b1], [3, b3], [4, b4], [6, b6]] as const) {
    const t = at('2026-11-29', `09:0${n}`);
    out.push({ id: next(), createdAt: t, updatedAt: t, at: t, type: 'bag_added', bagId, grams: 250 });
  }
  brewedBag.forEach((bagId, i) => {
    const date = addDays(START, i);
    const t = at(date, '07:30');
    if (i === 4) {
      // Swapped away from bag 1 because there was no time for a pour-over.
      out.push({ id: next(), createdAt: t, updatedAt: t, at: t, type: 'swapped', date, slot: 0, recommendedBagId: b1, chosenBagId: bagId, reason: 'no_time' });
    }
    if (i === 9) {
      out.push({ id: next(), createdAt: t, updatedAt: t, at: t, type: 'swapped', date, slot: 0, recommendedBagId: b6, chosenBagId: bagId, reason: 'mood' });
    }
    const brewed: LogEntry = { id: next(), createdAt: t, updatedAt: t, at: t, type: 'brewed', bagId, date, slot: 0, grams: 15 };
    out.push(brewed);
    if (i === 7) {
      // A mistaken tap, undone, then logged again.
      const u = at(date, '07:31');
      out.push({ id: next(), createdAt: u, updatedAt: u, at: u, type: 'unbrewed', brewedEntryId: brewed.id });
      const r = at(date, '07:32');
      out.push({ id: next(), createdAt: r, updatedAt: r, at: r, type: 'brewed', bagId, date, slot: 0, grams: 15 });
    }
    if (i === 0 || i === 3 || i === 5 || i === 11) {
      const r = at(date, '08:00');
      out.push({ id: next(), createdAt: r, updatedAt: r, at: r, type: 'rated', bagId, date, thumbs: i === 11 ? 'down' : 'up' });
    }
  });
  return out;
}

export const logSample: readonly LogEntry[] = Object.freeze(build());
