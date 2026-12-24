/**
 * The one plain sentence shown for each planned slot (wave 1 brief section 2.8).
 * All user-facing wording lives here so the UI never writes its own.
 * Only the weekday name and a count of cups appear; no other numbers. The coffee's name is
 * left out, because every screen shows the sentence right under that name.
 * Each sentence must be true of the slot it explains: it says "best days" only for a bag in
 * its best days, and "keeps the week varied" only when the cups next to it are different.
 */
import { diffDays } from '../../contracts';
import type { FreshnessCurve, ISODate } from '../../contracts';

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
  urgent: (phase: BagPhase, cupsLeft: number): string =>
    phase === 'best'
      ? `At its best now, with ${cups(cupsLeft)} left to use.`
      : `Fading, with ${cups(cupsLeft)} left to use up.`,
  heavyDay: (date: ISODate, phase: BagPhase): string =>
    phase === 'best'
      ? `${weekdayName(date)} looks heavy, so it gets your favourite that's at its best.`
      : phase === 'resting'
        ? `${weekdayName(date)} looks heavy, so it gets your best coffee, though it is still resting.`
        : `${weekdayName(date)} looks heavy, so it gets the best coffee you have that day.`,
  resting: (): string => 'Still resting, but nothing else is ready for this cup.',
  varied: (phase: BagPhase): string => `${PHASE_TEXT[phase]}, and it keeps the week varied.`,
  repeat: (phase: BagPhase): string => `${PHASE_TEXT[phase]}.`,
};

export type ReasonKind = 'locked' | 'urgent' | 'heavy_day' | 'resting' | 'varied' | 'repeat';

/** Where a bag is in its life on the day it is planned for. */
export type BagPhase = 'resting' | 'best' | 'fading' | 'past' | 'unknown';

const PHASE_TEXT: Readonly<Record<BagPhase, string>> = {
  resting: 'Still resting',
  best: 'In its best days',
  fading: 'Past its best days',
  past: 'Well past its best',
  unknown: 'Roast date unknown',
};

/** The phase for an age on a curve; null (age unknown) gives 'unknown'. */
export function phaseAt(curve: FreshnessCurve, age: number | null): BagPhase {
  if (age === null) return 'unknown';
  if (age < curve.restDays) return 'resting';
  if (age <= curve.peakEndDay) return 'best';
  return age <= curve.fadeEndDay ? 'fading' : 'past';
}

export interface ReasonFacts {
  locked: boolean;
  urgentSeed: boolean;
  heavyDay: boolean;
  bestOfDay: boolean;
  phase: BagPhase;
  /** The cup before or after this one has the same bag. */
  repeats: boolean;
  date: ISODate;
  cupsLeft: number;
}

/** The first rule that applies, as a kind. Rule 4 (absent bags) never produces a sentence. */
export function reasonKind(f: ReasonFacts): ReasonKind {
  if (f.locked) return 'locked';
  if (f.urgentSeed && f.phase !== 'resting' && f.phase !== 'unknown') return 'urgent';
  if (f.heavyDay && f.bestOfDay) return 'heavy_day';
  if (f.phase === 'resting') return 'resting';
  return f.repeats ? 'repeat' : 'varied';
}

export function reasonFor(f: ReasonFacts): string {
  switch (reasonKind(f)) {
    case 'locked':
      return reasonText.locked();
    case 'urgent':
      return reasonText.urgent(f.phase, f.cupsLeft);
    case 'heavy_day':
      return reasonText.heavyDay(f.date, f.phase);
    case 'resting':
      return reasonText.resting();
    case 'repeat':
      return reasonText.repeat(f.phase);
    default:
      return reasonText.varied(f.phase);
  }
}
