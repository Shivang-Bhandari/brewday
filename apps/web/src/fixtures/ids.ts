import type { Id } from '../contracts';

/** Stable, valid UUID v4 strings so fixtures and snapshots never change between runs. */
export function fixtureId(n: number): Id {
  return `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
}

/** The fixed "today" every fixture is written against: Monday 14 December 2026. */
export const FIXTURE_TODAY = '2026-12-14';
export const FIXTURE_CREATED_AT = '2026-12-01T07:00:00+05:30';
