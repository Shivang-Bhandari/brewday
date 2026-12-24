/*
 * Every sentence the Today screen writes itself. Plain and calm: no streaks, no blame.
 * Reasons for picks never come from here; they come from Assignment.reason.
 */
import { spokenTime } from '@brewday/ui/lib/duration';

import type { ISODate, PlanWarning, SwapReason } from '../../../contracts';

function dateOf(d: ISODate): Date {
  const [y, m, day] = d.split('-').map(Number) as [number, number, number];
  return new Date(y, m - 1, day);
}

/** "Monday". */
export function weekday(d: ISODate): string {
  return new Intl.DateTimeFormat('en-GB', { weekday: 'long' }).format(dateOf(d));
}

/** "Monday, 14 Dec", for the page header's eyebrow. */
export function longDate(d: ISODate): string {
  return new Intl.DateTimeFormat('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
  }).format(dateOf(d));
}

export function plural(n: number, one: string, many: string = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** "AeroPress, 15 g". */
export function methodAndDose(methodName: string | undefined, doseGrams: number): string {
  return methodName ? `${methodName}, ${doseGrams} g` : `${doseGrams} g`;
}

/** "235 g left, 15 doses". */
export function stockLine(gramsLeft: number, dosesLeft: number): string {
  return `${gramsLeft} g left, ${plural(dosesLeft, 'dose')}`;
}

export const SWAP_REASONS: ReadonlyArray<{ value: SwapReason; label: string }> = [
  { value: 'prefer', label: 'Prefer this one' },
  { value: 'no_time', label: 'No time' },
  { value: 'ran_out', label: 'Ran out' },
  { value: 'someone_else', label: 'Someone else is drinking' },
  { value: 'mood', label: 'Just felt like it' },
];

/** What choosing a reason also does, said before the swap is saved. */
export function swapEffect(
  reason: SwapReason | undefined,
  plannedName: string,
): string | undefined {
  if (reason === 'ran_out') return `${plannedName} will be marked as finished.`;
  if (reason === 'no_time') return "Today's brew time will drop to your quickest method.";
  return undefined;
}

/** Why a coffee cannot be swapped in today. */
export function blockedText(why: 'frozen' | 'no_time', brewMinutes: number): string {
  return why === 'frozen'
    ? 'In the freezer'
    : `Takes longer than the ${spokenTime(brewMinutes)} set for today`;
}

/** Where a warning's link goes: the Beans tab for stock problems, else the Schedule tab. */
export type WarningLink = 'stock' | 'plan';

export interface WarningText {
  text: string;
  link: WarningLink;
}

function listOf(items: string[]): string {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`;
}

/**
 * The planner's warnings in plain words, one banner each, except that every runs_out
 * becomes one banner (from its first date) and every no_time one banner (naming the days),
 * so a short week does not stack five banners. `bagName` looks up a bag's name.
 */
export function warningTexts(
  warnings: readonly PlanWarning[],
  today: ISODate,
  tomorrow: ISODate,
  bagName: (id: string) => string | undefined,
): WarningText[] {
  const day = (d: ISODate) => (d === today ? 'today' : d === tomorrow ? 'tomorrow' : weekday(d));
  const out: WarningText[] = [];
  const runsOut = [
    ...new Set(warnings.filter((w) => w.type === 'runs_out').map((w) => w.date)),
  ].sort();
  const noTime = [
    ...new Set(warnings.filter((w) => w.type === 'no_time').map((w) => w.date)),
  ].sort();

  for (const w of warnings) {
    if (w.type !== 'will_go_stale') continue;
    const name = bagName(w.bagId) ?? 'One of your coffees';
    out.push({
      text: `${name} will pass its best with about ${plural(w.dosesWasted, 'dose')} still in the bag.`,
      link: 'plan',
    });
  }
  const first = runsOut[0];
  if (first !== undefined) {
    out.push({
      text:
        runsOut.length === 1
          ? `There is no coffee left to plan for ${day(first)}.`
          : `There is no coffee left to plan from ${day(first)} on.`,
      link: 'stock',
    });
  }
  if (noTime.length > 0) {
    out.push({
      text: `None of your brew methods fits the time set for ${listOf(noTime.map(day))}.`,
      link: 'plan',
    });
  }
  for (const w of warnings) {
    if (w.type !== 'small_rotation') continue;
    out.push(
      w.bagCount === 0
        ? { text: 'There are no coffees in your rotation.', link: 'stock' }
        : {
            text: 'With one coffee there is little to plan. Add another when you have one.',
            link: 'stock',
          },
    );
  }
  return out;
}
