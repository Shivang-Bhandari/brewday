/**
 * Default values the data layer fills in. Settings defaults come from the comments
 * in src/contracts/types.ts; the two starter methods from wave 1 brief section 3.8.
 */
import type { BrewMethod, DayPlan, Id, ISODate, ISODateTime, Settings } from '../contracts';

export const DEFAULT_SETTINGS: Omit<Settings, 'id' | 'createdAt' | 'updatedAt'> = {
  planDays: 7,
  cupsPerDay: 1,
  maxBagsInRotation: 6,
  noRepeatGap: 1,
  varietyWeight: 0.3,
  defaultBrewMinutes: 10,
  defaultDoseGrams: 15,
  onboardingDone: false,
};

/** Part minutes are fine: 2.5 is 2:30. */
export const DEFAULT_METHODS: ReadonlyArray<Pick<BrewMethod, 'name' | 'minutes'>> = [
  { name: 'Pour-over', minutes: 3.5 },
  { name: 'AeroPress', minutes: 2.5 },
];

export const DEFAULT_GRAMS_TOTAL = 250;
export const DEFAULT_BUSYNESS = 3;

/** Used only when no settings row exists yet (the seed normally prevents that). */
const FALLBACK_STAMP: ISODateTime = '1970-01-01T00:00:00.000+00:00';

/**
 * A stable id for a day plan that is not stored, so React keys do not churn between
 * live-query runs. UUID v4 shaped, with the date in the first block. Key by date anyway:
 * setDayPlan upserts by date and gives the stored row its own newId().
 */
export function defaultDayPlanId(date: ISODate): Id {
  return `${date.replaceAll('-', '')}-0000-4000-8000-000000000000`;
}

/** The plan for a day the user never edited. Not written to the database. */
export function defaultDayPlan(date: ISODate, settings: Settings | undefined): DayPlan {
  const stamp = settings?.createdAt ?? FALLBACK_STAMP;
  return {
    id: defaultDayPlanId(date),
    createdAt: stamp,
    updatedAt: stamp,
    date,
    busyness: DEFAULT_BUSYNESS,
    important: false,
    brewMinutes: settings?.defaultBrewMinutes ?? DEFAULT_SETTINGS.defaultBrewMinutes,
    source: 'default',
  };
}

/**
 * Reason stored on an assignment the user chose (swap, or brewing another bag).
 * Same words as the core's locked-slot reason (wave 1 brief section 2.8, rule 1).
 */
export const LOCKED_REASON = 'You picked this one.';
