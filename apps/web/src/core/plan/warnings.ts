/** Plan warnings (wave 1 brief section 2.7), in a fixed order. */
import type { PlanWarning } from '../../contracts';
import type { PlanContext } from './score';
import { EMPTY, staleDoses } from './score';

/**
 * Order: will_go_stale (most doses first, then bag id), then runs_out and no_time by date and
 * slot, then small_rotation. One runs_out per date; one no_time per slot.
 */
export function buildWarnings(ctx: PlanContext, assign: readonly number[]): PlanWarning[] {
  const stale: { bagId: string; dosesWasted: number }[] = [];
  for (const b of ctx.bags) {
    if (!b.bag || b.bag.status === 'finished' || b.bag.storage === 'frozen') continue;
    const n = staleDoses(ctx, assign, b.index);
    if (n > 0) stale.push({ bagId: b.id, dosesWasted: n });
  }
  stale.sort(
    (a, b) => b.dosesWasted - a.dosesWasted || (a.bagId < b.bagId ? -1 : a.bagId > b.bagId ? 1 : 0),
  );

  const candidates = ctx.bags.filter(
    (b) => b.bag && b.bag.status !== 'finished' && b.bag.storage !== 'frozen',
  );
  const gaps: PlanWarning[] = [];
  const runsOutDates = new Set<string>();
  for (const sl of ctx.slots) {
    if ((assign[sl.index] ?? EMPTY) !== EMPTY) continue;
    // "no_time": some bag still had doses, but none of those bags has a method that fits the day.
    const withDoses = candidates.filter((b) => b.doses > 0);
    const anyFits = withDoses.some((b) => (b.methodByDay[sl.dayIndex] ?? null) !== null);
    if (withDoses.length > 0 && !anyFits) {
      gaps.push({ type: 'no_time', date: sl.date, slot: sl.slot });
    } else if (!runsOutDates.has(sl.date)) {
      runsOutDates.add(sl.date);
      gaps.push({ type: 'runs_out', date: sl.date });
    }
  }

  const out: PlanWarning[] = stale.map((s) => ({ type: 'will_go_stale', ...s }));
  out.push(...gaps);
  const bagCount = ctx.input.bags.filter(
    (s) => s.bag.status !== 'finished' && s.bag.storage !== 'frozen',
  ).length;
  if (bagCount < 2) out.push({ type: 'small_rotation', bagCount });
  return out;
}
