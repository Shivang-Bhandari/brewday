import { describe, expect, it } from 'vitest';

import type { Bag, BagState } from '../../../contracts';
import { bags6, FIXTURE_TODAY } from '../../../fixtures';
import {
  bagStatus,
  dayLabel,
  dosesLeftText,
  noTimeText,
  shortDate,
  staleText,
  weekdayOf,
} from './words';

const base = bags6[0] as Bag; // curve: rest 7, best until day 28, faded by day 45

function state(
  ageDays: number | null,
  fields: Partial<Bag> = {},
): Pick<BagState, 'bag' | 'ageDays'> {
  return { bag: { ...base, storage: 'sealed', ...fields }, ageDays };
}

describe('dates in words', () => {
  it('names weekdays and dates from the calendar, without a time zone', () => {
    expect(weekdayOf('2026-12-14')).toBe('Monday');
    expect(weekdayOf('2026-12-20')).toBe('Sunday');
    expect(dayLabel('2026-12-17')).toBe('Thursday 17 Dec');
    expect(dayLabel('2027-01-01')).toBe('Friday 1 Jan');
    expect(shortDate('2026-03-09')).toBe('9 Mar');
  });
});

describe('bagStatus', () => {
  it.each<[string, Pick<BagState, 'bag' | 'ageDays'>, string]>([
    ['frozen wins over age', state(3, { storage: 'frozen' }), 'Frozen'],
    ['unknown age', state(null), 'Roast date unknown'],
    ['ready tomorrow', state(6), 'Resting, best from tomorrow'],
    ['ready within the week', state(3), 'Resting, best from Friday'],
    ['ready later', state(0), 'Resting, best from 21 Dec'],
    ['first best day', state(7), 'At its best, 21 days left'],
    ['one day left', state(27), 'At its best, 1 day left'],
    ['last best day', state(28), 'At its best, last day today'],
    ['fading', state(29), 'Fading, use soon'],
    ['last fading day', state(45), 'Fading, use soon'],
    ['past its best', state(46), 'Past its best'],
    ['fractional age is floored', state(6.9), 'Resting, best from tomorrow'],
  ])('%s', (_name, s, expected) => {
    expect(bagStatus(s, FIXTURE_TODAY)).toBe(expected);
  });
});

describe('counts', () => {
  it('says doses left in plain words', () => {
    expect(dosesLeftText(16)).toBe('16 doses left');
    expect(dosesLeftText(1)).toBe('1 dose left');
    expect(dosesLeftText(0)).toBe('No doses left');
  });

  it('words the stale warning for one dose and for several', () => {
    expect(staleText(3)).toBe('3 doses may pass their best before you get to them.');
    expect(staleText(1)).toBe('1 dose may pass its best before you get to it.');
  });

  it('words the no_time warning with the minutes set', () => {
    expect(noTimeText(4)).toBe(
      'No brew method fits in 4 minutes, so nothing is planned for this cup.',
    );
    expect(noTimeText(1)).toBe(
      'No brew method fits in 1 minute, so nothing is planned for this cup.',
    );
  });
});
