/*
 * Duration: a brew time, such as "2:30 min" or "5 min". A screen reader would read "2:30"
 * as a time of day, so it gets "2 minutes 30 seconds" instead.
 */
import { shortTime, spokenTime } from '../lib/duration';

export function Duration({ minutes }: { minutes: number }) {
  return (
    <>
      <span aria-hidden>{shortTime(minutes)}</span>
      <span className="sr-only">{spokenTime(minutes)}</span>
    </>
  );
}
