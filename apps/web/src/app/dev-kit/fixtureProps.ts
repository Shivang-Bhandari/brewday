/*
 * Maps fixture domain types to the plain props the UI kit takes. This is the same job
 * wave 2 features do with live data; the kit page shows it once so they can copy it.
 */
import type { FreshnessBarProps } from '@brewday/ui/components/freshness-bar';
import type { SortableItem } from '@brewday/ui/components/sortable-list';

import { diffDays, type Bag, type BrewMethod, type DayPlan, type ISODate } from '../../contracts';

/** Age in days today, minus days frozen. Only for the kit; real screens use core.ageDays. */
export function fixtureAge(bag: Bag, today: ISODate): number | null {
  if (!bag.roastDate) return null;
  return Math.max(0, diffDays(today, bag.roastDate) - bag.frozenDays);
}

export function freshnessProps(bag: Bag, today: ISODate): FreshnessBarProps {
  return {
    restDays: bag.freshness.restDays,
    peakEndDay: bag.freshness.peakEndDay,
    fadeEndDay: bag.freshness.fadeEndDay,
    ageDays: fixtureAge(bag, today),
    frozen: bag.storage === 'frozen',
  };
}

const ROAST_WORD = { light: 'Light roast', medium: 'Medium roast', dark: 'Dark roast' } as const;

export function brewCardProps(bag: Bag, method: BrewMethod, time: string) {
  const roast = bag.roastLevel ? ROAST_WORD[bag.roastLevel] : 'Roast not set';
  return {
    eyebrow: `${time} · ${method.name}`,
    title: bag.name,
    details: [roast, `${bag.doseGrams} g`, bag.origin].filter(Boolean).join(' · '),
  };
}

export function sortableItems(bags: readonly Bag[]): SortableItem[] {
  return [...bags].sort((a, b) => a.rank - b.rank).map((b) => ({ id: b.id, label: b.name }));
}

const WEEKDAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
const WEEKDAY_LONG = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;

/** Weekday of an ISODate, computed as a calendar date (no time zone). */
export function weekday(date: ISODate): { short: string; long: string } {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  const index = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return { short: WEEKDAY[index] as string, long: WEEKDAY_LONG[index] as string };
}

export function dayRowProps(day: DayPlan, bag: Bag | undefined) {
  const { short, long } = weekday(day.date);
  return {
    tile: short,
    tileLabel: long,
    title: bag?.name ?? 'Nothing planned',
    subtitle: `Busyness ${day.busyness}${day.important ? ', important' : ''} · ${day.brewMinutes} min`,
  };
}
