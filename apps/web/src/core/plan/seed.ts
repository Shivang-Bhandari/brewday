/**
 * The planner's seed (wave 1 brief section 2.6, step 1), in the plan's rule order:
 *   0. each heavy day's first cup gets the best bag that can be brewed that day, and stays
 *      pinned there (owner decision 2026-12-12: "Always the best bag"),
 *   1. urgent bags take their earliest valid slots, but not while they rest and another is ready,
 *   2. the rest fill from the heaviest day down with the best valid bag,
 *   3. ties go to the oldest roast date, then the lowest id as text.
 */
import { diffDays } from '../../contracts';
import type { BagInfo, PlanContext } from './score';
import { HEAVY_DAY_WEIGHT } from './reasons';
import { EMPTY, countByBag, fitsSlot, lockedOnly } from './score';

/** Doses per day left before the bag's peak ends. Above 1 means it needs extra early cups. */
export function urgency(b: BagInfo, remaining: number): number {
  if (!b.bag || b.age === null) return 0;
  const daysLeft = b.bag.freshness.peakEndDay - b.age;
  return remaining / (daysLeft > 0 ? daysLeft : 1);
}

/** Tie-break: oldest roast date first (unknown last), then lowest id as text. */
export function compareTies(a: BagInfo, b: BagInfo): number {
  if (a.roastDate !== b.roastDate) {
    if (a.roastDate === null) return 1;
    if (b.roastDate === null) return -1;
    const d = diffDays(a.roastDate, b.roastDate);
    if (d !== 0) return d;
  }
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

const TIE = 1e-12;

/** True when bag `bi` already sits within `gap` slots (default noRepeatGap) of slot `si`. */
export function breaksGap(
  ctx: PlanContext,
  assign: readonly number[],
  bi: number,
  si: number,
  gap: number = ctx.noRepeatGap,
): boolean {
  for (let k = Math.max(0, si - gap); k <= Math.min(ctx.slots.length - 1, si + gap); k += 1) {
    if (k !== si && assign[k] === bi) return true;
  }
  return false;
}

export interface SeedResult {
  assign: number[];
  /** Slot indices filled by the urgent rule (step 1). */
  urgentSlots: Set<number>;
  /** Heavy-day slots given the day's best bag (step 0). The local search must not move them. */
  pinned: Set<number>;
}

/** The highest-Q bag that fits slot `si` and has a dose to spare; ties as compareTies. */
function bestFor(
  ctx: PlanContext,
  counts: readonly number[],
  si: number,
  dayIndex: number,
): BagInfo | undefined {
  let best: BagInfo | undefined;
  for (const b of ctx.bags) {
    if (!fitsSlot(ctx, b.index, si) || (counts[b.index] ?? 0) >= b.doses) continue;
    if (!best) {
      best = b;
      continue;
    }
    const qb = b.quality[dayIndex] ?? 0;
    const qBest = best.quality[dayIndex] ?? 0;
    if (qb > qBest + TIE || (Math.abs(qb - qBest) <= TIE && compareTies(b, best) < 0)) best = b;
  }
  return best;
}

export function seed(ctx: PlanContext): SeedResult {
  const assign = lockedOnly(ctx);
  const counts = countByBag(ctx, assign);
  const urgentSlots = new Set<number>();
  const pinned = new Set<number>();

  // Step 0: heavy days, heaviest first (then date order). A day whose cup the user locked
  // keeps their choice; otherwise its first free cup gets the best bag that day allows.
  const heavyDays = ctx.days
    .map((d, i) => ({ i, w: d.weight }))
    .filter((d) => d.w >= HEAVY_DAY_WEIGHT)
    .sort((a, b) => b.w - a.w || a.i - b.i);
  for (const { i } of heavyDays) {
    const daySlots = ctx.slots.filter((sl) => sl.dayIndex === i);
    if (daySlots.some((sl) => sl.locked)) continue;
    const first = daySlots[0];
    if (!first || assign[first.index] !== EMPTY) continue;
    const best = bestFor(ctx, counts, first.index, i);
    if (!best) continue;
    assign[first.index] = best.index;
    counts[best.index] = (counts[best.index] ?? 0) + 1;
    pinned.add(first.index);
  }

  // Step 1: urgent bags, most urgent first.
  const urgent = ctx.bags
    .filter((b) => b.assignable && urgency(b, b.doses - (counts[b.index] ?? 0)) > 1)
    .sort(
      (a, b) =>
        urgency(b, b.doses - (counts[b.index] ?? 0)) -
          urgency(a, a.doses - (counts[a.index] ?? 0)) || compareTies(a, b),
    );
  for (const b of urgent) {
    for (const sl of ctx.slots) {
      const remaining = b.doses - (counts[b.index] ?? 0);
      if (remaining <= 0 || urgency(b, remaining) <= 1) break;
      if (assign[sl.index] !== EMPTY || !fitsSlot(ctx, b.index, sl.index)) continue;
      if (ctx.tooEarly[b.index]?.[sl.index]) continue;
      assign[sl.index] = b.index;
      counts[b.index] = (counts[b.index] ?? 0) + 1;
      urgentSlots.add(sl.index);
    }
  }

  // Step 2: the remaining slots, heaviest day first (then date order), cup order within a day.
  const order = [...ctx.slots].sort(
    (a, b) =>
      (ctx.days[b.dayIndex]?.weight ?? 0) - (ctx.days[a.dayIndex]?.weight ?? 0) ||
      a.dayIndex - b.dayIndex ||
      a.slot - b.slot,
  );
  for (const sl of order) {
    if (assign[sl.index] !== EMPTY || sl.locked) continue;
    const valid = ctx.bags.filter(
      (b) => fitsSlot(ctx, b.index, sl.index) && (counts[b.index] ?? 0) < b.doses,
    );
    if (valid.length === 0) continue;
    const rested = valid.filter((b) => !ctx.tooEarly[b.index]?.[sl.index]);
    const usable = rested.length > 0 ? rested : valid;
    const spaced = usable.filter((b) => !breaksGap(ctx, assign, b.index, sl.index));
    const pool = spaced.length > 0 ? spaced : usable;
    let best: BagInfo | undefined;
    for (const b of pool) {
      if (!best) {
        best = b;
        continue;
      }
      const qb = b.quality[sl.dayIndex] ?? 0;
      const qBest = best.quality[sl.dayIndex] ?? 0;
      if (qb > qBest + TIE || (Math.abs(qb - qBest) <= TIE && compareTies(b, best) < 0)) best = b;
    }
    if (best) {
      assign[sl.index] = best.index;
      counts[best.index] = (counts[best.index] ?? 0) + 1;
    }
  }

  return { assign, urgentSlots, pinned };
}
