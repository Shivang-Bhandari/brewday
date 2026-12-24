/** Plain words for stock values. Kept in one place so screens and tests agree. */
import type {
  AgeChip,
  Bag,
  BagStorage,
  ISODate,
  ISODateTime,
  LogEntry,
  SwapReason,
} from '../../../contracts';

export const STORAGE_LABEL: Record<BagStorage, string> = {
  sealed: 'Sealed',
  open: 'Open',
  frozen: 'Frozen',
};

export const STORAGE_OPTIONS = (['sealed', 'open', 'frozen'] as const).map((value) => ({
  value,
  label: STORAGE_LABEL[value],
}));

export const AGE_OPTIONS: readonly { value: AgeChip; label: string }[] = [
  { value: 'this_week', label: 'This week' },
  { value: 'two_weeks', label: 'Two weeks' },
  { value: 'three_to_four_weeks', label: 'Three to four weeks' },
  { value: 'older', label: 'Older' },
  { value: 'unknown', label: 'Not sure' },
];

export const ROAST_LEVEL_OPTIONS: readonly {
  value: NonNullable<Bag['roastLevel']>;
  label: string;
}[] = [
  { value: 'light', label: 'Light' },
  { value: 'medium', label: 'Medium' },
  { value: 'dark', label: 'Dark' },
];

const SWAP_REASON: Record<SwapReason, string> = {
  prefer: 'you preferred it',
  no_time: 'there was no time',
  ran_out: 'the planned one ran out',
  someone_else: 'someone else was drinking',
  mood: 'you felt like it',
};

export function plural(n: number, one: string, many: string = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** What deleting a coffee takes with it, said before it happens. */
export function deleteText(brews: number): string {
  if (brews === 0) return 'This removes the coffee and its history. It cannot be undone.';
  const them = brews === 1 ? 'it' : 'them';
  return `This removes the coffee and the ${plural(brews, 'brew')} you logged from it, from your history and your passport. It cannot be undone. To keep ${them}, finish the bag instead.`;
}

export function dosesLeftText(doses: number): string {
  return doses === 0 ? 'No doses left' : `${plural(doses, 'dose')} left`;
}

/** "About 3 doses may pass their best before you get to them." */
export function staleText(dosesWasted: number): string {
  return `About ${plural(dosesWasted, 'dose')} may pass ${dosesWasted === 1 ? 'its' : 'their'} best before you get to ${dosesWasted === 1 ? 'it' : 'them'}.`;
}

const dayFormat = new Intl.DateTimeFormat('en-GB', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
});

/** "Mon 14 Dec" for a calendar date (no time zone shift). */
export function formatDate(date: ISODate): string {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  return dayFormat.format(new Date(y, m - 1, d));
}

/** "Mon 14 Dec" for a stored timestamp, in this device's time zone. */
export function formatAt(at: ISODateTime): string {
  return dayFormat.format(new Date(at));
}

/**
 * One plain sentence for a log entry about `bagId`. `nameOf` gives another bag's name
 * for swaps. Returns null for entries that say nothing about this bag.
 */
export function historyText(
  entry: LogEntry,
  bagId: string,
  nameOf: (id: string) => string,
): string | null {
  switch (entry.type) {
    case 'bag_added':
      return `Added, ${entry.grams} g in the bag`;
    case 'brewed':
      return `Brewed ${entry.grams} g`;
    case 'unbrewed':
      return 'A brew was undone';
    case 'swapped': {
      const why = entry.reason ? `, because ${SWAP_REASON[entry.reason]}` : '';
      if (entry.chosenBagId === bagId) {
        return `Picked instead of ${nameOf(entry.recommendedBagId)}${why}`;
      }
      return `Swapped for ${nameOf(entry.chosenBagId)}${why}`;
    }
    case 'rated':
      return entry.thumbs === 'up' ? 'Thumbs up' : 'Thumbs down';
    case 'grams_corrected':
      return `Grams left set to ${entry.gramsLeft} g`;
    case 'finished':
      return 'Finished';
    case 'storage_changed':
      if (entry.to === 'frozen') return 'Moved to the freezer';
      if (entry.from === 'frozen') return `Taken out of the freezer, now ${entry.to}`;
      return entry.to === 'open' ? 'Opened' : 'Marked as sealed';
    default:
      return null;
  }
}
