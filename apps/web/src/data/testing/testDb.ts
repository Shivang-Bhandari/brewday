/** Helpers for data-layer tests: a fresh database per test, a fixed clock, a spy planner. */
import { newId } from '../../contracts';
import type { PlannerService, PlanResult } from '../../contracts';
import type { Clock } from '../clock';
import { BrewdayDB, type BrewdayDBOptions } from '../db';

/** Monday 14 December 2026, 07:30 local time (the fixtures' FIXTURE_TODAY). */
export const TEST_NOW = new Date(2026, 11, 14, 7, 30, 0, 0);

/** A clock that reads `start` and moves on by `stepMs` each time it is read. */
export function steppingClock(
  start: Date = TEST_NOW,
  stepMs = 1000,
): Clock & { set(d: Date): void } {
  let t = start.getTime();
  const clock = (() => {
    const d = new Date(t);
    t += stepMs;
    return d;
  }) as Clock & { set(d: Date): void };
  clock.set = (d: Date) => {
    t = d.getTime();
  };
  return clock;
}

/** When the test database was first opened (and seeded): two weeks before TEST_NOW. */
export const SEED_NOW = new Date(2026, 10, 30, 9, 0, 0, 0);

export function makeTestDb(options: BrewdayDBOptions = {}): BrewdayDB {
  return new BrewdayDB(`test-${newId()}`, { now: () => SEED_NOW, ...options });
}

/** A planner that records triggers and does nothing else. */
export function spyPlanner(): PlannerService & { triggers: string[] } {
  const triggers: string[] = [];
  return {
    triggers,
    replan: (trigger) => {
      triggers.push(trigger);
      return Promise.resolve<PlanResult>({ slots: [], warnings: [], score: 0 });
    },
  };
}
