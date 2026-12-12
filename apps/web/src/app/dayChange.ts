import { useEffect, useRef } from 'react';

import { todayLocal, type PlannerService } from '../contracts';

/** Milliseconds from `now` until just after the next local midnight. */
export function msUntilNextLocalMidnight(now: Date): number {
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 1);
  return Math.max(1_000, next.getTime() - now.getTime());
}

function runReplan(planner: PlannerService, trigger: 'open' | 'day_changed'): void {
  // The planner may throw synchronously (wave 0 stub) or reject; neither may break the app.
  void Promise.resolve()
    .then(() => planner.replan(trigger))
    .catch((error: unknown) => {
      console.error(`planner.replan('${trigger}') failed`, error);
    });
}

/**
 * Planner triggers from the shell (wave 1 brief 4.4):
 * - replan('open') once when the app starts;
 * - replan('day_changed') when the page becomes visible on a new local date, and from a
 *   timer set for local midnight.
 */
export function usePlannerTriggers(planner: PlannerService, now: () => Date): void {
  const started = useRef(false);
  const lastDate = useRef<string | null>(null);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    lastDate.current = todayLocal(now());
    runReplan(planner, 'open');
  }, [planner, now]);

  useEffect(() => {
    const checkDay = () => {
      const today = todayLocal(now());
      if (lastDate.current !== null && today !== lastDate.current) {
        lastDate.current = today;
        runReplan(planner, 'day_changed');
      }
    };

    let timer: ReturnType<typeof setTimeout>;
    const schedule = () => {
      timer = setTimeout(() => {
        checkDay();
        schedule();
      }, msUntilNextLocalMidnight(now()));
    };
    schedule();

    const onVisibility = () => {
      if (document.visibilityState === 'visible') checkDay();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [planner, now]);
}
