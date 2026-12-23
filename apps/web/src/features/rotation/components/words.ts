/*
 * The words the rotation screens show, kept in one place so tests can check them.
 * Plain and calm: no streaks, no guilt. Reasons for picks are never written here; they
 * come from Assignment.reason.
 */
import { addDays, diffDays } from '../../../contracts';
import type { BagState, DayPlan, ISODate } from '../../../contracts';

const WEEKDAYS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;
const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

function partsOf(date: ISODate): { weekday: string; day: number; month: string } {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  const dt = new Date(Date.UTC(y, m - 1, d));
  return {
    weekday: WEEKDAYS[dt.getUTCDay()] ?? '',
    day: dt.getUTCDate(),
    month: MONTHS[dt.getUTCMonth()] ?? '',
  };
}

/** "Thursday". Calendar arithmetic only, so no time zone can shift the day. */
export function weekdayOf(date: ISODate): string {
  return partsOf(date).weekday;
}

/** "Thursday 17 Dec". */
export function dayLabel(date: ISODate): string {
  const { weekday, day, month } = partsOf(date);
  return `${weekday} ${day} ${month}`;
}

/** "17 Dec". */
export function shortDate(date: ISODate): string {
  const { day, month } = partsOf(date);
  return `${day} ${month}`;
}

function count(n: number, one: string, many: string): string {
  return n === 1 ? `1 ${one}` : `${n} ${many}`;
}

/** When a resting bag is ready, said the way a person would: tomorrow, a weekday, or a date. */
function readyWhen(ready: ISODate, today: ISODate): string {
  const away = diffDays(ready, today);
  if (away <= 1) return 'tomorrow';
  if (away <= 6) return weekdayOf(ready);
  return shortDate(ready);
}

/**
 * The status line under a bag in the rotation: "Resting, best from Tuesday",
 * "At its best, 12 days left", "Fading, use soon", "Frozen".
 * Based on the bag's age (core.ageDays, frozen days removed) and its freshness curve.
 */
export function bagStatus(state: Pick<BagState, 'bag' | 'ageDays'>, today: ISODate): string {
  const { bag, ageDays } = state;
  if (bag.storage === 'frozen') return 'Frozen';
  if (ageDays === null) return 'Roast date unknown';
  const age = Math.max(0, Math.floor(ageDays));
  const { restDays, peakEndDay, fadeEndDay } = bag.freshness;
  if (age < restDays)
    return `Resting, best from ${readyWhen(addDays(today, restDays - age), today)}`;
  if (age <= peakEndDay) {
    const left = peakEndDay - age;
    return left === 0
      ? 'At its best, last day today'
      : `At its best, ${count(left, 'day', 'days')} left`;
  }
  if (age <= fadeEndDay) return 'Fading, use soon';
  return 'Past its best';
}

const LOAD = {
  1: 'Light day',
  2: 'Fairly light day',
  3: 'Normal day',
  4: 'Heavy day',
  5: 'Very heavy day',
} as const;

/** How a day is set, in one line: "Heavy day, important, 10 min to brew". */
export function daySummary(day: Pick<DayPlan, 'busyness' | 'important' | 'brewMinutes'>): string {
  return `${LOAD[day.busyness]}${day.important ? ', important' : ''}, ${day.brewMinutes} min to brew`;
}

/** "8 doses left". */
export function dosesLeftText(doses: number): string {
  return doses <= 0 ? 'No doses left' : `${count(doses, 'dose', 'doses')} left`;
}

/** The will_go_stale warning on a bag's row. */
export function staleText(doses: number): string {
  return `${count(doses, 'dose', 'doses')} may pass ${doses === 1 ? 'its' : 'their'} best before you get to ${doses === 1 ? 'it' : 'them'}.`;
}

/** The no_time warning under a day. */
export function noTimeText(minutes: number): string {
  return `No brew method fits in ${count(minutes, 'minute', 'minutes')}, so nothing is planned for this cup.`;
}

/** The runs_out warning under a day. */
export const RUNS_OUT_TEXT = 'No coffee left to plan for this day.';

/** A slot with no assignment and no warning yet (the planner has not run). */
export const NOT_PLANNED_TEXT = 'Not planned yet.';

export const SKIP_TEXT = 'Change a day that looks heavy. The defaults are fine otherwise.';

export const SAVE_FAILED_TEXT = "That change didn't save. Please try again.";
