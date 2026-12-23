/**
 * core.plan: which bag to brew in each slot of the planning window (wave 1 brief 2.5 to 2.8).
 * Deterministic: the same input always gives the same slots, reasons, warnings and score.
 */
import type { PlanInput, PlanResult, PlannedSlot } from '../../contracts';
import { improve } from './improve';
import { ageOn } from '../freshness';
import { HEAVY_DAY_WEIGHT, phaseAt, reasonFor } from './reasons';
import type { PlanContext } from './score';
import { EMPTY, buildContext } from './score';
import { breaksGap, seed } from './seed';
import { buildWarnings } from './warnings';

const TIE = 1e-12;

/** Is bag `bi` the highest-Q bag that could be brewed on this day? */
function isBestOfDay(ctx: PlanContext, bi: number, dayIndex: number): boolean {
  const q = ctx.bags[bi]?.quality[dayIndex] ?? 0;
  return ctx.bags.every(
    (b) =>
      !b.assignable ||
      (b.methodByDay[dayIndex] ?? null) === null ||
      (b.quality[dayIndex] ?? 0) <= q + TIE,
  );
}

export function plan(input: PlanInput): PlanResult {
  const ctx = buildContext(input);
  const seeded = seed(ctx);
  const best = improve(ctx, seeded.assign, undefined, seeded.pinned);
  const assign = best.assign;

  const slots: PlannedSlot[] = [];
  for (const sl of ctx.slots) {
    const bi = assign[sl.index] ?? EMPTY;
    if (bi === EMPTY) continue;
    const b = ctx.bags[bi];
    if (!b) continue;
    const day = ctx.days[sl.dayIndex];
    const methodId = sl.locked ? sl.locked.methodId : b.methodByDay[sl.dayIndex];
    if (!methodId) continue; // cannot happen: unlocked slots only take bags whose method fits
    const reason = reasonFor({
      locked: sl.locked !== null,
      urgentSeed: seeded.urgentSlots.has(sl.index) && seeded.assign[sl.index] === bi,
      heavyDay: (day?.weight ?? 0) >= HEAVY_DAY_WEIGHT,
      bestOfDay: isBestOfDay(ctx, bi, sl.dayIndex),
      phase: b.bag ? phaseAt(b.bag.freshness, ageOn(b.bag, sl.date, input.today)) : 'unknown',
      repeats: breaksGap(ctx, assign, bi, sl.index, 1),
      date: sl.date,
      cupsLeft: b.doses,
    });
    slots.push({
      date: sl.date,
      slot: sl.slot,
      bagId: b.id,
      methodId,
      reason,
      locked: sl.locked !== null,
    });
  }

  return { slots, warnings: buildWarnings(ctx, assign), score: best.score };
}

export { buildContext, scoreAssignment, scoreParts, scoreSlots } from './score';
export { seed } from './seed';
export { improve } from './improve';
