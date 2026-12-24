/*
 * Brew times in words. A time is held in minutes and may hold part of one: 2.5 is 2:30.
 * Seconds are what people set, so a time is always read to the nearest second.
 */

export function toSeconds(minutes: number): number {
  return Math.round(minutes * 60);
}

/** "2:30", "12:00", from seconds. */
export function clock(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

/** "2:30 min", or "5 min" for whole minutes. */
export function shortTime(minutes: number): string {
  const seconds = toSeconds(minutes);
  return `${seconds % 60 === 0 ? seconds / 60 : clock(seconds)} min`;
}

/** "2 minutes 30 seconds", "5 minutes": for sentences and for screen readers. */
export function spokenTime(minutes: number): string {
  const seconds = toSeconds(minutes);
  const part = (n: number, unit: string) => (n === 0 ? '' : `${n} ${unit}${n === 1 ? '' : 's'}`);
  return (
    [part(Math.floor(seconds / 60), 'minute'), part(seconds % 60, 'second')]
      .filter(Boolean)
      .join(' ') || '0 minutes'
  );
}

/**
 * Seconds from what someone typed: "2:30", "2.30" and "2,30" are 2 minutes 30, since phone
 * keypads have no colon, and so is "230"; "2.5" is two and a half minutes; "3" is 3 minutes.
 * NaN when unclear.
 */
export function parseClock(text: string): number {
  const typed = text.trim();
  const clocked = /^(\d+)[:.,]?([0-5]\d)$/.exec(typed);
  if (clocked) return Number(clocked[1]) * 60 + Number(clocked[2]);
  if (!/^\d{1,2}([.,]\d)?$/.test(typed)) return Number.NaN;
  return toSeconds(Number(typed.replace(',', '.')));
}
