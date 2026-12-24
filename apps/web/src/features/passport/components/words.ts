/** Plain words for the passport. Kept in one place so screens and tests agree. */
import { harvestText, type Cup } from '../../../core';
import type { ISODate } from '../../../contracts';

export function plural(n: number, one: string, many: string = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}

const longDate = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});
const shortDate = new Intl.DateTimeFormat('en-GB', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
});

function local(date: ISODate): Date {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  return new Date(y, m - 1, d);
}

/** "14 Dec 2026" */
export function formatStampDate(date: ISODate): string {
  return longDate.format(local(date));
}

/** "Mon 14 Dec" */
export function formatDay(date: ISODate): string {
  return shortDate.format(local(date)).replace(',', '');
}

/** "Crop 2024/25, 2025/26", or that no bag says. */
export function cropText(harvestYears: readonly number[]): string {
  return harvestYears.length > 0
    ? `Crop ${harvestYears.map(harvestText).join(', ')}`
    : 'Crop year not noted';
}

/** "Busyness 5 of 5, important day" */
export function hardnessText(cup: Pick<Cup, 'busyness' | 'important'>): string {
  return `Busyness ${cup.busyness} of 5${cup.important ? ', important day' : ''}`;
}
