import { describe, expect, it } from 'vitest';

import { isISODate } from '../contracts';
import { FIXTURE_TODAY, bags6, dayPlans6, logSample, methods6, rotation1 } from '.';

describe('fixtures (brief section 7)', () => {
  it('rotation6 has six bags ranked 1 to 6, one frozen', () => {
    expect(bags6).toHaveLength(6);
    expect(bags6.map((b) => b.rank).sort()).toEqual([1, 2, 3, 4, 5, 6]);
    expect(bags6.filter((b) => b.storage === 'frozen')).toHaveLength(1);
    expect(new Set(bags6.map((b) => b.id)).size).toBe(6);
  });

  it('has Pour-over 12 minutes and AeroPress 5 minutes', () => {
    expect(methods6.map((m) => [m.name, m.minutes])).toEqual([
      ['Pour-over', 12],
      ['AeroPress', 5],
    ]);
  });

  it('has 7 day plans from FIXTURE_TODAY, Thursday busyness 5 and important', () => {
    expect(dayPlans6).toHaveLength(7);
    expect(dayPlans6[0]?.date).toBe(FIXTURE_TODAY);
    const thursday = dayPlans6.find((d) => d.date === '2026-12-17');
    expect(thursday).toMatchObject({ busyness: 5, important: true });
  });

  it('rotation1 has a single bag', () => {
    expect(rotation1.bags).toHaveLength(1);
  });

  it('log sample entries are well formed and point at rotation6 bags', () => {
    expect(logSample.length).toBeGreaterThan(0);
    const bagIds = new Set(bags6.map((b) => b.id));
    for (const entry of logSample) {
      expect(entry.id).toBeTruthy();
      if ('bagId' in entry && entry.bagId) expect(bagIds.has(entry.bagId)).toBe(true);
      if ('date' in entry && entry.date) expect(isISODate(entry.date)).toBe(true);
    }
  });
});
