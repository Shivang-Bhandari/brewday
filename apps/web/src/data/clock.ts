/**
 * The data layer's only clock. Commands, the planner and the seed take a Clock so
 * tests can pin "now"; the app uses systemClock.
 */
import { todayLocal } from '../contracts';
import type { ISODate, ISODateTime } from '../contracts';

export type Clock = () => Date;

export const systemClock: Clock = () => new Date();

function pad(n: number, width = 2): string {
  return String(Math.abs(n)).padStart(width, '0');
}

/** Full ISO 8601 with the device's own offset, e.g. 2026-12-14T07:30:00.000+05:30. */
export function toISODateTime(d: Date): ISODateTime {
  const offset = -d.getTimezoneOffset();
  const sign = offset >= 0 ? '+' : '-';
  const abs = Math.abs(offset);
  return (
    `${pad(d.getFullYear(), 4)}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` +
    `T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}.${pad(d.getMilliseconds(), 3)}` +
    `${sign}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`
  );
}

/** The local calendar date (in this device's time zone) of a stored timestamp. */
export function localDateOf(at: ISODateTime): ISODate {
  return todayLocal(new Date(at));
}

/** Milliseconds since the epoch, for ordering timestamps written with different offsets. */
export function timeOf(at: ISODateTime): number {
  const t = Date.parse(at);
  return Number.isNaN(t) ? 0 : t;
}
