import { describe, expect, it } from 'vitest';

import type { Bag } from '../contracts';
import {
  DEFAULT_CURVES,
  ageDays,
  ageOn,
  defaultCurve,
  estimateRoastDate,
  factorAtAge,
  freshnessFactor,
} from './freshness';

const TODAY = '2026-12-14';
const CURVE = { restDays: 7, peakEndDay: 28, fadeEndDay: 45, floor: 0.3 };

function bag(fields: Partial<Bag> = {}): Bag {
  return {
    id: 'b1',
    createdAt: '2026-12-01T07:00:00+05:30',
    updatedAt: '2026-12-01T07:00:00+05:30',
    name: 'Test Bag',
    gramsTotal: 250,
    doseGrams: 15,
    rank: 1,
    methodIds: [],
    freshness: CURVE,
    storage: 'sealed',
    frozenDays: 0,
    status: 'in_rotation',
    ...fields,
  };
}

describe('defaultCurve', () => {
  it('gives the brief 2.3 table by roast level', () => {
    expect(defaultCurve('light')).toEqual({
      restDays: 7,
      peakEndDay: 35,
      fadeEndDay: 56,
      floor: 0.3,
    });
    expect(defaultCurve('medium')).toEqual({
      restDays: 5,
      peakEndDay: 28,
      fadeEndDay: 49,
      floor: 0.3,
    });
    expect(defaultCurve('dark')).toEqual({
      restDays: 3,
      peakEndDay: 21,
      fadeEndDay: 42,
      floor: 0.3,
    });
  });

  it('uses medium when the roast level is missing', () => {
    expect(defaultCurve()).toEqual(DEFAULT_CURVES.medium);
    expect(defaultCurve(undefined)).toEqual(defaultCurve('medium'));
  });

  it('returns a copy the caller may change', () => {
    const c = defaultCurve('light');
    c.restDays = 99;
    expect(defaultCurve('light').restDays).toBe(7);
  });
});

describe('estimateRoastDate', () => {
  it.each([
    ['this_week', '2026-12-10'],
    ['two_weeks', '2026-11-30'],
    ['three_to_four_weeks', '2026-11-20'],
    ['older', '2026-11-02'],
  ] as const)('%s maps to %s', (chip, date) => {
    expect(estimateRoastDate(chip, TODAY)).toBe(date);
  });

  it('unknown maps to null', () => {
    expect(estimateRoastDate('unknown', TODAY)).toBeNull();
  });
});

describe('ageDays', () => {
  it('counts days since the roast date', () => {
    expect(ageDays(bag({ roastDate: '2026-11-28' }), TODAY)).toBe(16);
  });

  it('subtracts days spent frozen', () => {
    expect(ageDays(bag({ roastDate: '2026-12-02', frozenDays: 5 }), TODAY)).toBe(7);
  });

  it('is never below 0', () => {
    expect(ageDays(bag({ roastDate: '2026-12-20' }), TODAY)).toBe(0);
    expect(ageDays(bag({ roastDate: '2026-12-10', frozenDays: 30 }), TODAY)).toBe(0);
  });

  it('uses the age chip when the roast date is missing', () => {
    const addedToday = { createdAt: `${TODAY}T07:00:00+05:30` };
    expect(ageDays(bag({ ...addedToday, ageChip: 'two_weeks' }), TODAY)).toBe(14);
    expect(ageDays(bag({ ...addedToday, ageChip: 'older', frozenDays: 2 }), TODAY)).toBe(40);
  });

  it('keeps ageing a bag added with only an age chip', () => {
    const chipOnly = bag({ createdAt: '2026-12-01T07:00:00+05:30', ageChip: 'two_weeks' });
    expect(ageDays(chipOnly, '2026-12-01')).toBe(14);
    expect(ageDays(chipOnly, TODAY)).toBe(27);
  });

  it('prefers the exact roast date over the chip', () => {
    expect(ageDays(bag({ roastDate: '2026-12-13', ageChip: 'older' }), TODAY)).toBe(1);
  });

  it('is null with no roast date and an unknown or missing chip', () => {
    expect(ageDays(bag({ ageChip: 'unknown' }), TODAY)).toBeNull();
    expect(ageDays(bag(), TODAY)).toBeNull();
  });
});

describe('ageOn', () => {
  it('adds the days between today and the date', () => {
    expect(ageOn(bag({ roastDate: '2026-12-10' }), '2026-12-17', TODAY)).toBe(7);
  });

  it('keeps today’s age for a frozen bag', () => {
    expect(ageOn(bag({ roastDate: '2026-12-10', storage: 'frozen' }), '2026-12-30', TODAY)).toBe(4);
  });

  it('never goes below 0 for a date before today', () => {
    expect(ageOn(bag({ roastDate: '2026-12-13' }), '2026-12-01', TODAY)).toBe(0);
  });
});

describe('freshnessFactor', () => {
  const roastOn = (age: number) => bag({ roastDate: addDaysBack(age) });
  function addDaysBack(age: number): string {
    const d = new Date(Date.UTC(2026, 11, 14 - age));
    return d.toISOString().slice(0, 10);
  }

  it('is 0.8 when the age is unknown', () => {
    expect(freshnessFactor(bag(), TODAY, TODAY)).toBe(0.8);
  });

  it('rises linearly from 0.6 at roast to 1.0 at restDays', () => {
    expect(freshnessFactor(roastOn(0), TODAY, TODAY)).toBeCloseTo(0.6, 12);
    expect(freshnessFactor(roastOn(3), TODAY, TODAY)).toBeCloseTo(0.6 + 0.4 * (3 / 7), 12);
    expect(freshnessFactor(roastOn(7), TODAY, TODAY)).toBe(1);
  });

  it('is 1.0 from restDays to peakEndDay', () => {
    expect(freshnessFactor(roastOn(16), TODAY, TODAY)).toBe(1);
    expect(freshnessFactor(roastOn(28), TODAY, TODAY)).toBe(1);
  });

  it('falls linearly to the floor at fadeEndDay, then stays there', () => {
    expect(freshnessFactor(roastOn(36), TODAY, TODAY)).toBeCloseTo(1 - 0.7 * (8 / 17), 12);
    expect(freshnessFactor(roastOn(45), TODAY, TODAY)).toBeCloseTo(0.3, 12);
    expect(freshnessFactor(roastOn(80), TODAY, TODAY)).toBe(0.3);
  });

  it('ages the bag to the planned date', () => {
    // Age 4 today, 7 on Thursday: the rest ends.
    expect(freshnessFactor(roastOn(4), '2026-12-17', TODAY)).toBe(1);
  });

  it('does not age a frozen bag', () => {
    const frozen = bag({ roastDate: addDaysBack(4), storage: 'frozen' });
    expect(freshnessFactor(frozen, '2026-12-17', TODAY)).toBeCloseTo(0.6 + 0.4 * (4 / 7), 12);
  });

  it('uses the age chip when there is no roast date', () => {
    expect(
      freshnessFactor(
        bag({ createdAt: `${TODAY}T07:00:00+05:30`, ageChip: 'older' }),
        TODAY,
        TODAY,
      ),
    ).toBeCloseTo(1 - 0.7 * (14 / 17), 12);
  });
});

describe('factorAtAge', () => {
  it('handles a curve with no rest and no fade', () => {
    const c = { restDays: 0, peakEndDay: 10, fadeEndDay: 10, floor: 0.4 };
    expect(factorAtAge(c, 0)).toBe(1);
    expect(factorAtAge(c, 10)).toBe(1);
    expect(factorAtAge(c, 11)).toBe(0.4);
  });

  it('stays between 0 and 1 for an out-of-range floor', () => {
    expect(factorAtAge({ restDays: 1, peakEndDay: 2, fadeEndDay: 3, floor: -1 }, 9)).toBe(0);
    expect(factorAtAge({ restDays: 1, peakEndDay: 2, fadeEndDay: 3, floor: 2 }, 9)).toBe(1);
  });
});
