import { describe, expect, it } from 'vitest';

import { settings6 } from '../fixtures';
import { msUntilNextLocalMidnight } from './dayChange';
import { guard } from './guard';

describe('guard', () => {
  const done = { ...settings6, onboardingDone: true };
  const notDone = { ...settings6, onboardingDone: false };

  it.each([
    [undefined, '/', { kind: 'splash' }],
    [notDone, '/', { kind: 'redirect', to: '/onboarding' }],
    [notDone, '/stock/abc', { kind: 'redirect', to: '/onboarding' }],
    [notDone, '/onboarding', { kind: 'render' }],
    [notDone, '/onboarding/bags', { kind: 'render' }],
    [notDone, '/onboardingx', { kind: 'redirect', to: '/onboarding' }],
    [done, '/onboarding', { kind: 'redirect', to: '/' }],
    [done, '/onboarding/bags', { kind: 'redirect', to: '/' }],
    [done, '/plan', { kind: 'render' }],
  ] as const)('%o at %s', (settings, path, expected) => {
    expect(guard(settings, path)).toEqual(expected);
  });
});

describe('msUntilNextLocalMidnight', () => {
  it('counts to one second past the next local midnight', () => {
    expect(msUntilNextLocalMidnight(new Date(2026, 11, 14, 23, 59, 0))).toBe(61_000);
    expect(msUntilNextLocalMidnight(new Date(2026, 11, 14, 0, 0, 0))).toBe(86_401_000);
  });
});
