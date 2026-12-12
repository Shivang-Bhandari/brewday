/**
 * The one plain sentence shown for each planned slot (wave 1 brief section 2.8).
 * All user-facing wording lives here so the UI never writes its own.
 * Only the bag name, the weekday name and a count of cups appear; no other numbers.
 */
import { diffDays } from '../../contracts';
import type { ISODate } from '../../contracts';

export const WEEKDAYS = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
] as const;

/** A known Monday, used to name weekdays without reading the clock or a time zone. */
const A_MONDAY: ISODate = '2024-01-01';

export function weekdayName(date: ISODate): string {
  const k = ((diffDays(date, A_MONDAY) % 7) + 7) % 7;
  return WEEKDAYS[k] ?? '';
}

/** A day at or above this weight counts as heavy for reason 3. */
export const HEAVY_DAY_WEIGHT = 0.75;

function cups(n: number): string {
  return n === 1 ? '1 cup' : `${n} cups`;
}

export const reasonText = {
  locked: (): string => 'You picked this one.',
  urgent: (name: string, cupsLeft: number): string =>
    `${name} is at its best now and has ${cups(cupsLeft)} left to use.`,
  heavyDay: (date: ISODate): string =>
    `${weekdayName(date)} looks heavy, so it gets your favourite that's at its best.`,
  varied: (name: string): string => `${name} is in its best days and keeps the week varied.`,
};

export type ReasonKind = 'locked' | 'urgent' | 'heavy_day' | 'varied';

export interface ReasonFacts {
  locked: boolean;
  urgentSeed: boolean;
  heavyDay: boolean;
  bestOfDay: boolean;
  name: string;
  date: ISODate;
  cupsLeft: number;
}

/** The first rule that applies, as a kind. Rule 4 (absent bags) never produces a sentence. */
export function reasonKind(f: ReasonFacts): ReasonKind {
  if (f.locked) return 'locked';
  if (f.urgentSeed) return 'urgent';
  if (f.heavyDay && f.bestOfDay) return 'heavy_day';
  return 'varied';
}

export function reasonFor(f: ReasonFacts): string {
  switch (reasonKind(f)) {
    case 'locked':
      return reasonText.locked();
    case 'urgent':
      return reasonText.urgent(f.name, f.cupsLeft);
    case 'heavy_day':
      return reasonText.heavyDay(f.date);
    default:
      return reasonText.varied(f.name);
  }
}
