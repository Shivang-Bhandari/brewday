/** Day weight: how much a day needs a good cup (wave 1 brief section 2.4). */
import type { DayPlan } from '../contracts';

/** Extra weight for a day marked important [Guessing]. */
export const IMPORTANT_BONUS = 0.3;

/** (busyness - 1) / 4, plus IMPORTANT_BONUS when important, capped at 1. Never below 0. */
export function dayWeight(day: DayPlan): number {
  const base = (day.busyness - 1) / 4 + (day.important ? IMPORTANT_BONUS : 0);
  return Math.min(1, Math.max(0, base));
}
