import { describe, expect, it } from 'vitest';

import type { CoreApi } from '../contracts';
import { FIXTURE_TODAY, bags6, dayPlans6, logSample, rotation6 } from '../fixtures';
import * as exported from '.';
import { core } from '.';

const NAMES: (keyof CoreApi)[] = [
  'defaultCurve',
  'estimateRoastDate',
  'ageDays',
  'freshnessFactor',
  'dayWeight',
  'gramsLeft',
  'plan',
];

// Every non-test source file in src/core, as text (Vite's import.meta.glob, no file I/O in core itself).
const SOURCES = import.meta.glob(['./**/*.ts', '!./**/*.test.ts'], {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

describe('core', () => {
  it('has exactly the CoreApi functions, each also exported by name', () => {
    expect(Object.keys(core).sort()).toEqual([...NAMES].sort());
    for (const name of NAMES) {
      expect(typeof core[name]).toBe('function');
      expect(exported[name]).toBe(core[name]);
    }
  });

  it('runs every CoreApi function without a stub error', () => {
    const b = bags6[0];
    const d = dayPlans6[0];
    if (!b || !d) throw new Error('fixtures missing');
    expect(core.defaultCurve('light').restDays).toBe(7);
    expect(core.estimateRoastDate('two_weeks', FIXTURE_TODAY)).toBe('2026-11-30');
    expect(core.ageDays(b, FIXTURE_TODAY)).toBe(16);
    expect(core.freshnessFactor(b, FIXTURE_TODAY, FIXTURE_TODAY)).toBe(1);
    expect(core.dayWeight(d)).toBe(0.5);
    expect(core.gramsLeft(b, [...logSample])).toBe(175);
    const result = core.plan({
      today: FIXTURE_TODAY,
      days: dayPlans6,
      bags: rotation6.bags.map((bag) => exported.bagState(bag, logSample, FIXTURE_TODAY)),
      methods: [...rotation6.methods],
      locked: [],
      settings: rotation6.settings,
    });
    expect(result.slots).toHaveLength(7);
  });

  it('has no NotImplementedError left in src/core', () => {
    const files = Object.keys(SOURCES);
    expect(files.length).toBeGreaterThan(5);
    for (const [file, text] of Object.entries(SOURCES)) {
      expect(text.includes('NotImplementedError'), file).toBe(false);
    }
  });
});
