import type { ISODate } from './types';

/*
 * ISODate is a calendar date ('YYYY-MM-DD') in the user's own time zone.
 * Never derive one from toISOString(): that is UTC, and in India at 1 AM it gives yesterday.
 * Day arithmetic below uses Date.UTC only as a timezone-free calendar, so DST and offsets never shift a day.
 */

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

function pad(n: number, width = 2): string {
  return String(n).padStart(width, '0');
}

function parts(d: ISODate): [number, number, number] {
  const m = ISO_DATE.exec(d);
  if (!m) throw new RangeError(`Not an ISODate: ${d}`);
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const day = Number(m[3]);
  const check = new Date(Date.UTC(y, mo - 1, day));
  if (check.getUTCFullYear() !== y || check.getUTCMonth() !== mo - 1 || check.getUTCDate() !== day) {
    throw new RangeError(`Not a real calendar date: ${d}`);
  }
  return [y, mo, day];
}

function fromUtcMs(ms: number): ISODate {
  const dt = new Date(ms);
  return `${pad(dt.getUTCFullYear(), 4)}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`;
}

/** Today's date in the device's local time zone. `now` is injectable for tests. */
export function todayLocal(now: Date = new Date()): ISODate {
  return `${pad(now.getFullYear(), 4)}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** d plus n calendar days (n may be negative). */
export function addDays(d: ISODate, n: number): ISODate {
  if (!Number.isInteger(n)) throw new RangeError(`addDays needs a whole number, got ${n}`);
  const [y, mo, day] = parts(d);
  return fromUtcMs(Date.UTC(y, mo - 1, day + n));
}

/** Whole calendar days from b to a (a - b). diffDays('2026-12-14', '2026-12-12') === 2. */
export function diffDays(a: ISODate, b: ISODate): number {
  const [ay, am, ad] = parts(a);
  const [by, bm, bd] = parts(b);
  return Math.round((Date.UTC(ay, am - 1, ad) - Date.UTC(by, bm - 1, bd)) / 86_400_000);
}

export function isISODate(value: string): value is ISODate {
  try {
    parts(value);
    return true;
  } catch {
    return false;
  }
}
