/**
 * The planner's objective (wave 1 brief section 2.5).
 *
 * `buildContext` turns a PlanInput into flat arrays (slots, bags, values, method choices) once,
 * so that the seed, the local search and the warnings all read the same numbers.
 * `scoreAssignment` is the one total-score function every step uses.
 */
import { addDays, diffDays } from '../../contracts';
import type { Bag, BrewMethod, DayPlan, Id, ISODate, PlanInput, Settings } from '../../contracts';
import { dayWeight } from '../days';
import { ageDays, ageOn, effectiveRoastDate, freshnessFactor } from '../freshness';
import { HEAVY_DAY_WEIGHT } from './reasons';

/** Score lost for each dose that will go stale [Guessing]. */
export const WASTE_PENALTY = 0.5;
/** Variety penalty for two slots holding the same bag within noRepeatGap slots [Guessing]. */
export const REPEAT_PENALTY = 1;
/**
 * Cost of a repeat within noRepeatGap that another ready bag could have avoided. Settings
 * promises "how many cups go by before the same coffee can come back", so this is larger than
 * any single cup's value (at most 2) and is not scaled by the variety slider.
 */
export const AVOIDABLE_REPEAT_PENALTY = 3;
/**
 * Cost of planning a coffee that is still resting while a ready one fits the slot. Larger than
 * everything else a slot can gain or lose, so it is a rule rather than a trade-off (owner,
 * 2026-12-24). The first cup of a heavy day is exempt: it always gets the best bag.
 */
export const RESTING_PENALTY = 100;
/** Variety penalty for two neighbouring slots sharing a non-empty origin or process [Guessing]. */
export const NEIGHBOUR_PENALTY = 0.25;
/** prefer() for the favourite and for the lowest-ranked bag; linear in between. */
export const PREFER_TOP = 1;
export const PREFER_BOTTOM = 0.5;
/** Moves must raise the score by more than this to count. */
export const EPSILON = 1e-9;

/** Marks a slot with no bag. */
export const EMPTY = -1;

export interface SlotInfo {
  index: number;
  date: ISODate;
  slot: number;
  dayIndex: number;
  /** Whole days from today to this slot's date. */
  dayOffset: number;
  /** Set for locked slots: index into ctx.bags and the method the user chose. */
  locked: { bag: number; methodId: Id } | null;
}

export interface DayInfo {
  date: ISODate;
  plan: DayPlan;
  weight: number;
}

export interface BagInfo {
  index: number;
  id: Id;
  bag: Bag | null; // null for a locked slot's bag that is not in the input
  name: string;
  /** Doses at the start of the plan (locked slots use these too). */
  doses: number;
  /** May the planner put this bag in an unlocked slot? (not finished, not frozen, has doses) */
  assignable: boolean;
  /** prefer(b) from rank. */
  prefer: number;
  /** Q(b, d) per day index. */
  quality: number[];
  /** Method chosen for this bag on each day index, or null when none fits (constraint 2). */
  methodByDay: (Id | null)[];
  /** Roast date used for tie-breaks (oldest first); null sorts last. */
  roastDate: ISODate | null;
  /** Age today, or null when unknown. */
  age: number | null;
  /** Can its doses go stale? False for frozen bags and bags of unknown age. */
  canGoStale: boolean;
  /** The date its age reaches fadeEndDay (only when canGoStale). */
  lastUsefulDate: ISODate | null;
  /** Whole days from today to lastUsefulDate (only when canGoStale). */
  lastUsefulOffset: number;
  originKey: string;
  processKey: string;
}

export interface PlanContext {
  input: PlanInput;
  today: ISODate;
  settings: Settings;
  days: DayInfo[];
  slots: SlotInfo[];
  bags: BagInfo[];
  /** value[bag][slot] = (1 + dayWeight) x Q, or 0 for a bag that cannot be valued. */
  value: number[][];
  /**
   * avoidable[bag][slot]: could a different bag that is ready to drink take this slot?
   * False for locked slots and for the first cup of a heavy day, which always gets the best bag.
   */
  avoidable: boolean[][];
  /**
   * tooEarly[bag][slot]: is the bag still resting that day while a different bag that is ready
   * could take the slot? False for the same slots as `avoidable`.
   */
  tooEarly: boolean[][];
  cupsPerDay: number;
  noRepeatGap: number;
  varietyWeight: number;
  windowEnd: ISODate | null;
  /** Whole days from today to windowEnd. */
  windowEndOffset: number;
}

function textKey(s: string | undefined): string {
  return (s ?? '').trim().toLowerCase();
}

/** Method for a bag on a day: default if it fits, else the slowest that fits, ties by name then id. */
export function chooseMethod(
  bag: Bag,
  day: DayPlan,
  methods: readonly BrewMethod[],
  defaultMethodId: Id | undefined,
): Id | null {
  const fits = methods.filter(
    (m) =>
      m.minutes <= day.brewMinutes && (bag.methodIds.length === 0 || bag.methodIds.includes(m.id)),
  );
  if (fits.length === 0) return null;
  if (defaultMethodId !== undefined && fits.some((m) => m.id === defaultMethodId)) {
    return defaultMethodId;
  }
  const best = [...fits].sort(
    (a, b) =>
      b.minutes - a.minutes ||
      (a.name < b.name ? -1 : a.name > b.name ? 1 : 0) ||
      (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  )[0];
  return best ? best.id : null;
}

function compareText(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function buildContext(input: PlanInput): PlanContext {
  const { settings, today } = input;
  const cupsPerDay = Math.max(0, Math.floor(settings.cupsPerDay));
  const planDays = Math.max(0, Math.floor(settings.planDays));

  // Days: one per date, sorted, from today on, at most planDays.
  const seen = new Set<ISODate>();
  const dayPlans = [...input.days]
    .sort((a, b) => compareText(a.date, b.date) || compareText(a.id, b.id))
    .filter((d) => {
      if (seen.has(d.date) || diffDays(d.date, today) < 0) return false;
      seen.add(d.date);
      return true;
    })
    .slice(0, planDays);
  const days: DayInfo[] = dayPlans.map((plan) => ({
    date: plan.date,
    plan,
    weight: dayWeight(plan),
  }));

  // Bags: input order does not matter; sort by rank then id so everything downstream is stable.
  const states = [...input.bags].sort(
    (a, b) => a.bag.rank - b.bag.rank || compareText(a.bag.id, b.bag.id),
  );
  const nonFinished = states.filter((s) => s.bag.status !== 'finished');
  const preferById = new Map<Id, number>();
  nonFinished.forEach((s, i) => {
    const p =
      nonFinished.length <= 1
        ? PREFER_TOP
        : PREFER_TOP - (PREFER_TOP - PREFER_BOTTOM) * (i / (nonFinished.length - 1));
    preferById.set(s.bag.id, p);
  });

  const bags: BagInfo[] = [];
  const bagIndexById = new Map<Id, number>();
  for (const s of states) {
    if (bagIndexById.has(s.bag.id)) continue;
    const bag = s.bag;
    const doses = Math.max(0, Math.floor(s.dosesLeft));
    const frozen = bag.storage === 'frozen';
    const age = ageDays(bag, today);
    const prefer = preferById.get(bag.id) ?? 0;
    const quality = days.map((d) => prefer * freshnessFactor(bag, d.date, today));
    const methodByDay = days.map((d) =>
      chooseMethod(bag, d.plan, input.methods, settings.defaultMethodId),
    );
    const canGoStale = !frozen && age !== null;
    const index = bags.length;
    bags.push({
      index,
      id: bag.id,
      bag,
      name: bag.name,
      doses,
      assignable: bag.status !== 'finished' && !frozen && doses > 0,
      prefer,
      quality,
      methodByDay,
      roastDate: effectiveRoastDate(bag, today),
      age,
      canGoStale,
      lastUsefulDate:
        canGoStale && age !== null ? addDays(today, lastUsefulOffsetOf(bag, age)) : null,
      lastUsefulOffset: canGoStale && age !== null ? lastUsefulOffsetOf(bag, age) : 0,
      originKey: textKey(bag.origin),
      processKey: textKey(bag.process),
    });
    bagIndexById.set(bag.id, index);
  }

  // Slots: date order, then cup order. Locked assignments fill their slots first.
  const lockedByKey = new Map<string, { bagId: Id; methodId: Id }>();
  const lockedSorted = [...input.locked].sort(
    (a, b) => compareText(a.date, b.date) || a.slot - b.slot || compareText(a.id, b.id),
  );
  for (const a of lockedSorted) {
    const key = `${a.date}#${a.slot}`;
    if (!lockedByKey.has(key)) lockedByKey.set(key, { bagId: a.bagId, methodId: a.methodId });
  }

  const slots: SlotInfo[] = [];
  days.forEach((d, dayIndex) => {
    for (let s = 0; s < cupsPerDay; s += 1) {
      const lock = lockedByKey.get(`${d.date}#${s}`);
      let locked: SlotInfo['locked'] = null;
      if (lock) {
        let bi = bagIndexById.get(lock.bagId);
        if (bi === undefined) {
          // A locked bag the input does not list (for example, finished). Keep the slot as chosen.
          bi = bags.length;
          bags.push({
            index: bi,
            id: lock.bagId,
            bag: null,
            name: '',
            doses: 0,
            assignable: false,
            prefer: 0,
            quality: days.map(() => 0),
            methodByDay: days.map(() => null),
            roastDate: null,
            age: null,
            canGoStale: false,
            lastUsefulDate: null,
            lastUsefulOffset: 0,
            originKey: '',
            processKey: '',
          });
          bagIndexById.set(lock.bagId, bi);
        }
        locked = { bag: bi, methodId: lock.methodId };
      }
      slots.push({
        index: slots.length,
        date: d.date,
        slot: s,
        dayIndex,
        dayOffset: diffDays(d.date, today),
        locked,
      });
    }
  });

  const value = bags.map((b) =>
    slots.map((sl) => (1 + (days[sl.dayIndex]?.weight ?? 0)) * (b.quality[sl.dayIndex] ?? 0)),
  );

  // Ready: rested, and not past the day it has faded by. A bag of unknown age counts as ready,
  // as it does when it is added.
  const ready = bags.map((b) =>
    days.map((d, di) => {
      if (!b.bag || !b.assignable || (b.methodByDay[di] ?? null) === null) return false;
      const age = ageOn(b.bag, d.date, today);
      return age === null || (age >= b.bag.freshness.restDays && age <= b.bag.freshness.fadeEndDay);
    }),
  );
  const lockedDays = new Set(slots.filter((sl) => sl.locked).map((sl) => sl.dayIndex));
  const avoidable = bags.map((b) =>
    slots.map((sl) => {
      if (sl.locked) return false;
      const heavy = (days[sl.dayIndex]?.weight ?? 0) >= HEAVY_DAY_WEIGHT;
      if (heavy && sl.slot === 0 && !lockedDays.has(sl.dayIndex)) return false;
      return bags.some((other) => other.index !== b.index && ready[other.index]?.[sl.dayIndex]);
    }),
  );
  const tooEarly = bags.map((b) =>
    slots.map((sl) => {
      if (!b.bag || !avoidable[b.index]?.[sl.index]) return false;
      const age = ageOn(b.bag, sl.date, today);
      return age !== null && age < b.bag.freshness.restDays;
    }),
  );

  const windowEnd = days.length > 0 ? (days[days.length - 1]?.date ?? null) : null;
  return {
    input,
    today,
    settings,
    days,
    slots,
    bags,
    value,
    avoidable,
    tooEarly,
    cupsPerDay,
    noRepeatGap: Math.max(0, Math.floor(settings.noRepeatGap)),
    varietyWeight: settings.varietyWeight,
    windowEnd,
    windowEndOffset: windowEnd === null ? 0 : diffDays(windowEnd, today),
  };
}

/** Days from today until the bag's age reaches fadeEndDay. Rounded so a fractional curve cannot throw. */
function lastUsefulOffsetOf(bag: Bag, age: number): number {
  return Math.round(bag.freshness.fadeEndDay - age);
}

/** Stale doses for one bag, given how many slots it holds in total and on or before its last useful day. */
function staleFromCounts(ctx: PlanContext, b: BagInfo, total: number, upToLast: number): number {
  if (!b.canGoStale || ctx.windowEnd === null) return 0;
  const after = b.lastUsefulOffset - ctx.windowEndOffset;
  if (after > 0) return Math.max(0, b.doses - total - after * ctx.cupsPerDay);
  return Math.max(0, b.doses - upToLast);
}

/** Doses of one bag that will go stale under an assignment (brief 2.5). 0 for frozen bags. */
export function staleDoses(ctx: PlanContext, assign: readonly number[], bagIndex: number): number {
  const b = ctx.bags[bagIndex];
  if (!b) return 0;
  let total = 0;
  let upToLast = 0;
  for (const sl of ctx.slots) {
    if (assign[sl.index] !== bagIndex) continue;
    total += 1;
    if (sl.dayOffset <= b.lastUsefulOffset) upToLast += 1;
  }
  return staleFromCounts(ctx, b, total, upToLast);
}

/** Variety penalty (brief 2.5): repeats within noRepeatGap, and neighbours sharing origin or process. */
export function varietyPenalty(ctx: PlanContext, assign: readonly number[]): number {
  let penalty = 0;
  const n = ctx.slots.length;
  for (let i = 0; i < n; i += 1) {
    const bi = assign[i] ?? EMPTY;
    if (bi === EMPTY) continue;
    for (let j = i + 1; j <= i + ctx.noRepeatGap && j < n; j += 1) {
      if (assign[j] === bi) penalty += REPEAT_PENALTY;
    }
    const next = assign[i + 1] ?? EMPTY;
    if (next !== EMPTY) {
      const a = ctx.bags[bi];
      const b = ctx.bags[next];
      if (a && b) {
        const sameOrigin = a.originKey !== '' && a.originKey === b.originKey;
        const sameProcess = a.processKey !== '' && a.processKey === b.processKey;
        if (sameOrigin || sameProcess) penalty += NEIGHBOUR_PENALTY;
      }
    }
  }
  return penalty;
}

/** Repeats within noRepeatGap where another ready bag could have taken one of the two cups. */
export function avoidableRepeats(ctx: PlanContext, assign: readonly number[]): number {
  let count = 0;
  const n = ctx.slots.length;
  for (let i = 0; i < n; i += 1) {
    const bi = assign[i] ?? EMPTY;
    if (bi === EMPTY) continue;
    const row = ctx.avoidable[bi];
    for (let j = i + 1; j <= i + ctx.noRepeatGap && j < n; j += 1) {
      if (assign[j] === bi && (row?.[i] || row?.[j])) count += 1;
    }
  }
  return count;
}

export interface ScoreParts {
  value: number;
  stale: number;
  variety: number;
  /** Avoidable repeats, counted by avoidableRepeats. */
  repeats: number;
  /** Slots holding a coffee that is still resting although a ready one fits. */
  early: number;
  total: number;
}

export function scoreParts(ctx: PlanContext, assign: readonly number[]): ScoreParts {
  // One pass over the slots: the local search calls this for every move it tries.
  const nBags = ctx.bags.length;
  const total = new Array<number>(nBags).fill(0);
  const upToLast = new Array<number>(nBags).fill(0);
  let value = 0;
  let early = 0;
  for (const sl of ctx.slots) {
    const bi = assign[sl.index] ?? EMPTY;
    if (bi === EMPTY) continue;
    value += ctx.value[bi]?.[sl.index] ?? 0;
    if (ctx.tooEarly[bi]?.[sl.index]) early += 1;
    total[bi] = (total[bi] ?? 0) + 1;
    const b = ctx.bags[bi];
    if (b && sl.dayOffset <= b.lastUsefulOffset) upToLast[bi] = (upToLast[bi] ?? 0) + 1;
  }
  let stale = 0;
  for (const b of ctx.bags)
    stale += staleFromCounts(ctx, b, total[b.index] ?? 0, upToLast[b.index] ?? 0);
  const variety = varietyPenalty(ctx, assign);
  const repeats = avoidableRepeats(ctx, assign);
  return {
    value,
    stale,
    variety,
    repeats,
    early,
    total:
      value -
      WASTE_PENALTY * stale -
      ctx.varietyWeight * variety -
      AVOIDABLE_REPEAT_PENALTY * repeats -
      RESTING_PENALTY * early,
  };
}

/** Total score: slot values minus waste, variety, avoidable repeats and early cups (brief 2.5). */
export function scoreAssignment(ctx: PlanContext, assign: readonly number[]): number {
  return scoreParts(ctx, assign).total;
}

/** An assignment with only the locked slots filled. */
export function lockedOnly(ctx: PlanContext): number[] {
  return ctx.slots.map((sl) => (sl.locked ? sl.locked.bag : EMPTY));
}

/** How many slots each bag holds. */
export function countByBag(ctx: PlanContext, assign: readonly number[]): number[] {
  const counts = ctx.bags.map(() => 0);
  for (const bi of assign) if (bi !== EMPTY && counts[bi] !== undefined) counts[bi] += 1;
  return counts;
}

/** Can bag `bi` go in unlocked slot `si`, ignoring dose counts? (constraints 2 and 3) */
export function fitsSlot(ctx: PlanContext, bi: number, si: number): boolean {
  const b = ctx.bags[bi];
  const sl = ctx.slots[si];
  if (!b || !sl || sl.locked || !b.assignable) return false;
  return (b.methodByDay[sl.dayIndex] ?? null) !== null;
}

/**
 * Score any list of (date, slot, bagId) with the planner's objective. Used to compare the planner
 * with simple rules. Slots outside the window or for unknown bags are ignored.
 */
export function scoreSlots(
  input: PlanInput,
  slots: readonly { date: ISODate; slot: number; bagId: Id }[],
): number {
  const ctx = buildContext(input);
  const assign = lockedOnly(ctx);
  for (const s of slots) {
    const si = ctx.slots.findIndex((x) => x.date === s.date && x.slot === s.slot);
    const bi = ctx.bags.findIndex((b) => b.id === s.bagId);
    if (si >= 0 && bi >= 0 && !ctx.slots[si]?.locked) assign[si] = bi;
  }
  return scoreAssignment(ctx, assign);
}
