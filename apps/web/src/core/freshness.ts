/**
 * Freshness: how good a bag tastes on a given day (wave 1 brief section 2.3).
 * Pure functions. Dates come in as arguments; nothing here reads the clock.
 */
import { addDays, diffDays, isISODate } from '../contracts';
import type { AgeChip, Bag, FreshnessCurve, ISODate } from '../contracts';

type RoastLevel = NonNullable<Bag['roastLevel']>;

/**
 * Default curves by roast level, in days from roast (minus frozen days).
 * Every value is a starting guess to tune [Guessing]; keep them in this one table.
 */
export const DEFAULT_CURVES: Readonly<Record<RoastLevel, Readonly<FreshnessCurve>>> = {
  light: { restDays: 7, peakEndDay: 35, fadeEndDay: 56, floor: 0.3 },
  medium: { restDays: 5, peakEndDay: 28, fadeEndDay: 49, floor: 0.3 },
  dark: { restDays: 3, peakEndDay: 21, fadeEndDay: 42, floor: 0.3 },
};

/** Days before today that each age chip stands for [Guessing on each value]. */
export const AGE_CHIP_DAYS: Readonly<Record<AgeChip, number | null>> = {
  this_week: 4,
  two_weeks: 14,
  three_to_four_weeks: 24,
  older: 42,
  unknown: null,
};

/** Factor at roast day; it rises linearly to 1.0 at restDays [Guessing]. */
export const FRESH_START_FACTOR = 0.6;
/** Factor for a bag whose age is unknown [Guessing]. */
export const UNKNOWN_AGE_FACTOR = 0.8;

/** The default curve for a roast level; medium when the level is missing. Returns a fresh copy. */
export function defaultCurve(roastLevel?: Bag['roastLevel']): FreshnessCurve {
  return { ...DEFAULT_CURVES[roastLevel ?? 'medium'] };
}

/** The roast date an age chip implies, or null for 'unknown'. */
export function estimateRoastDate(chip: AgeChip, today: ISODate): ISODate | null {
  const days = AGE_CHIP_DAYS[chip];
  return days === null ? null : addDays(today, -days);
}

/**
 * The roast date to use for a bag: the exact one, else the one its age chip implied on the
 * day the bag was added, else null. The chip is anchored to the day it was given (the local
 * date in createdAt), so a bag added "two weeks old" keeps getting older. `today` is only the
 * fallback when createdAt has no readable date.
 */
export function effectiveRoastDate(bag: Bag, today: ISODate): ISODate | null {
  if (bag.roastDate) return bag.roastDate;
  if (bag.ageChip) {
    const added = bag.createdAt.slice(0, 10);
    return estimateRoastDate(bag.ageChip, isISODate(added) ? added : today);
  }
  return null;
}

/** Age in days on `today`: days since roast minus days spent frozen. Never below 0; null when unknown. */
export function ageDays(bag: Bag, today: ISODate): number | null {
  const roast = effectiveRoastDate(bag, today);
  if (roast === null) return null;
  return Math.max(0, diffDays(today, roast) - bag.frozenDays);
}

/** The bag's age on `onDate`. A bag that stays frozen does not age, so it keeps today's age. */
export function ageOn(bag: Bag, onDate: ISODate, today: ISODate): number | null {
  const age = ageDays(bag, today);
  if (age === null) return null;
  if (bag.storage === 'frozen') return age;
  return Math.max(0, age + diffDays(onDate, today));
}

/** Factor for a given age on a curve, 0 to 1. */
export function factorAtAge(curve: FreshnessCurve, age: number): number {
  const { restDays, peakEndDay, fadeEndDay, floor } = curve;
  let f: number;
  if (age < restDays) {
    f = FRESH_START_FACTOR + (1 - FRESH_START_FACTOR) * (age / restDays);
  } else if (age <= peakEndDay) {
    f = 1;
  } else if (age <= fadeEndDay) {
    // fadeEndDay > peakEndDay here, because peakEndDay < age <= fadeEndDay.
    f = 1 - (1 - floor) * ((age - peakEndDay) / (fadeEndDay - peakEndDay));
  } else {
    f = floor;
  }
  return Math.min(1, Math.max(0, f));
}

/** How good the bag is on `onDate`, 0 to 1 (brief 2.3). */
export function freshnessFactor(bag: Bag, onDate: ISODate, today: ISODate): number {
  const age = ageOn(bag, onDate, today);
  if (age === null) return UNKNOWN_AGE_FACTOR;
  return factorAtAge(bag.freshness, age);
}
