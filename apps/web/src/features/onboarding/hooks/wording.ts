/**
 * Words the first-time flow shows: day labels and planner warnings worded for a first
 * look. Plain and calm, no blame. Reasons for picks are never written here; they come
 * from Assignment.reason.
 */
import type { Bag, ISODate, PlanWarning } from '../../../contracts';

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

function utcDate(date: ISODate): Date {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1));
}

/** 'Monday' for '2026-12-14'. Calendar arithmetic only, so time zones never shift it. */
export function weekdayName(date: ISODate): string {
  return WEEKDAYS[utcDate(date).getUTCDay()] ?? '';
}

/** 'MON' for '2026-12-14', for a day tile. */
export function weekdayShort(date: ISODate): string {
  return weekdayName(date).slice(0, 3).toUpperCase();
}

/** 'Monday 14 December'. */
export function dayLabel(date: ISODate): string {
  const d = utcDate(date);
  return `${weekdayName(date)} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()] ?? ''}`;
}

const NUMBER_WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'];

function countWord(n: number): string {
  return NUMBER_WORDS[n] ?? String(n);
}

export interface WarningMessage {
  key: string;
  text: string;
  /** small_rotation offers to add more coffees. */
  offerMore?: boolean;
}

/**
 * Turns the planner's warnings into a few calm sentences. Warnings of one kind are
 * grouped, so a first look shows one line per kind, not one per day.
 */
export function warningMessages(
  warnings: readonly PlanWarning[],
  bags: readonly Pick<Bag, 'id' | 'name'>[],
): WarningMessage[] {
  const names = new Map(bags.map((b) => [b.id, b.name]));
  const messages: WarningMessage[] = [];

  const stale = [
    ...new Set(warnings.flatMap((w) => (w.type === 'will_go_stale' ? [w.bagId] : []))),
  ];
  if (stale.length === 1) {
    const name = names.get(stale[0] ?? '') ?? 'One of your coffees';
    messages.push({ key: 'stale', text: `${name} will pass its best before you finish it.` });
  } else if (stale.length > 1) {
    messages.push({
      key: 'stale',
      text: `${countWord(stale.length)} of your coffees will pass their best before you finish them.`,
    });
  }

  const empty = [
    ...new Set(warnings.flatMap((w) => (w.type === 'runs_out' ? [w.date] : []))),
  ].sort();
  if (empty.length === 1) {
    messages.push({
      key: 'runs_out',
      text: `There is no coffee to plan for ${weekdayName(empty[0] ?? '')} yet. Another coffee would fill it.`,
    });
  } else if (empty.length > 1) {
    messages.push({
      key: 'runs_out',
      text: `${countWord(empty.length)} days have no coffee to plan yet. Another coffee would fill them.`,
    });
  }

  const short = [
    ...new Set(warnings.flatMap((w) => (w.type === 'no_time' ? [w.date] : []))),
  ].sort();
  if (short.length === 1) {
    messages.push({
      key: 'no_time',
      text: `${weekdayName(short[0] ?? '')} has less time than your quickest brew method takes.`,
    });
  } else if (short.length > 1) {
    messages.push({
      key: 'no_time',
      text: `${countWord(short.length)} days have less time than your quickest brew method takes.`,
    });
  }

  if (warnings.some((w) => w.type === 'small_rotation')) {
    messages.push({
      key: 'small_rotation',
      text: 'With one coffee there is little to sort. Add another and Brewday can start rotating them.',
      offerMore: true,
    });
  }

  return messages;
}
