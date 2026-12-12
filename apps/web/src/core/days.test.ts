import { describe, expect, it } from 'vitest';

import type { DayPlan } from '../contracts';
import { dayWeight } from './days';

function day(busyness: DayPlan['busyness'], important = false): DayPlan {
  return {
    id: 'd',
    createdAt: '2026-12-01T07:00:00+05:30',
    updatedAt: '2026-12-01T07:00:00+05:30',
    date: '2026-12-14',
    busyness,
    important,
    brewMinutes: 10,
    source: 'default',
  };
}

describe('dayWeight', () => {
  it.each([
    [1, 0],
    [2, 0.25],
    [3, 0.5],
    [4, 0.75],
    [5, 1],
  ] as const)('busyness %i gives %f', (b, w) => {
    expect(dayWeight(day(b))).toBe(w);
  });

  it('adds 0.3 for an important day', () => {
    expect(dayWeight(day(1, true))).toBeCloseTo(0.3, 12);
    expect(dayWeight(day(3, true))).toBeCloseTo(0.8, 12);
  });

  it('caps at 1', () => {
    expect(dayWeight(day(4, true))).toBe(1);
    expect(dayWeight(day(5, true))).toBe(1);
  });
});
