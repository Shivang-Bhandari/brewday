/*
 * FreshnessBar: where a bag is in its life, as a bar with three parts (resting, best
 * days, fading) and a marker for today. It takes plain numbers, not a Bag: the feature
 * passes the bag's curve and its age in days (from core.ageDays).
 *
 * The bar itself is decorative; the same information is always given as a sentence,
 * such as "In its best days, 12 days left". The sentence is visible by default; with
 * `hideText` it is kept for screen readers only.
 */
import { cn } from '../lib/utils';

export interface FreshnessBarProps {
  /** Days from roast until it is ready (resting before this). */
  restDays: number;
  /** Last day of its best days. */
  peakEndDay: number;
  /** Day by which it has faded to its floor. */
  fadeEndDay: number;
  /** Age in days today (minus days frozen), or null when the roast date is unknown. */
  ageDays: number | null;
  /** The bag is in the freezer, so it is not ageing. */
  frozen?: boolean;
  /** Keep the sentence for screen readers only. */
  hideText?: boolean;
  className?: string;
}

function days(n: number): string {
  return n === 1 ? '1 day' : `${n} days`;
}

/** The sentence a FreshnessBar shows. Exported so screens and tests can reuse it. */
export function freshnessText({
  restDays,
  peakEndDay,
  fadeEndDay,
  ageDays,
  frozen = false,
}: Pick<
  FreshnessBarProps,
  'restDays' | 'peakEndDay' | 'fadeEndDay' | 'ageDays' | 'frozen'
>): string {
  if (ageDays === null) return 'Roast date unknown';
  const age = Math.max(0, Math.floor(ageDays));
  if (frozen) return `In the freezer, paused at day ${age}`;
  if (age < restDays) return `Resting, at its best in ${days(restDays - age)}`;
  if (age <= peakEndDay) {
    const left = peakEndDay - age;
    return left === 0 ? 'In its best days, last day today' : `In its best days, ${days(left)} left`;
  }
  if (age <= fadeEndDay) return `Past its best, fading over the next ${days(fadeEndDay - age)}`;
  return 'Past its best';
}

export function FreshnessBar({
  restDays,
  peakEndDay,
  fadeEndDay,
  ageDays,
  frozen = false,
  hideText = false,
  className,
}: FreshnessBarProps) {
  // A short tail after fadeEndDay so a stale bag's marker still has room.
  const total = Math.max(1, fadeEndDay + Math.max(3, Math.round(fadeEndDay * 0.12)));
  const pct = (n: number) => `${(Math.min(Math.max(n, 0), total) / total) * 100}%`;
  const text = freshnessText({ restDays, peakEndDay, fadeEndDay, ageDays, frozen });

  return (
    <div className={cn('w-full', className)}>
      <div aria-hidden className="relative h-2 w-full overflow-visible rounded-pill bg-border">
        <div
          className="absolute inset-y-0 left-0 rounded-l-pill bg-chip"
          style={{ width: pct(restDays) }}
        />
        <div
          className="absolute inset-y-0 bg-accent"
          style={{ left: pct(restDays), width: `calc(${pct(peakEndDay)} - ${pct(restDays)})` }}
        />
        <div
          className="absolute inset-y-0 bg-linear-to-r from-accent to-border"
          style={{ left: pct(peakEndDay), width: `calc(${pct(fadeEndDay)} - ${pct(peakEndDay)})` }}
        />
        {ageDays !== null ? (
          <div
            data-testid="freshness-marker"
            className={cn(
              'absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-pill border-2 border-surface bg-text',
              frozen && 'bg-text-muted',
            )}
            style={{ left: pct(ageDays) }}
          />
        ) : null}
      </div>
      <p className={cn('mt-1.5 text-footnote text-text-muted', hideText && 'sr-only')}>{text}</p>
    </div>
  );
}
