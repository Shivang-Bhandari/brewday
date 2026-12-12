import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { addDays, diffDays, isISODate, todayLocal } from './dates';

const isoDate = fc
  .date({ min: new Date(Date.UTC(1990, 0, 1)), max: new Date(Date.UTC(2090, 11, 31)), noInvalidDate: true })
  .map((d) => d.toISOString().slice(0, 10));

describe('dates', () => {
  it('reads the local calendar date, not UTC', () => {
    expect(todayLocal(new Date(2026, 11, 14, 1, 0))).toBe('2026-12-14');
  });

  it('adds and diffs across month and year ends', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2028-03-01', -1)).toBe('2028-02-29');
    expect(diffDays('2026-12-14', '2026-12-12')).toBe(2);
  });

  it('rejects dates that do not exist', () => {
    expect(isISODate('2026-02-30')).toBe(false);
    expect(isISODate('2026-12-14')).toBe(true);
    expect(() => addDays('2026-12-14', 0.5)).toThrow(RangeError);
  });

  it('addDays and diffDays are inverses (property)', () => {
    fc.assert(
      fc.property(isoDate, fc.integer({ min: -2000, max: 2000 }), (d, n) => {
        expect(diffDays(addDays(d, n), d)).toBe(n);
      }),
    );
  });
});
