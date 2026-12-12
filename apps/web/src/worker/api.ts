/**
 * What the planner worker exposes (wave 3 brief section 2): `plan(input)`, which runs the
 * pure core planner. Kept apart from planner.worker.ts so tests can call it directly
 * (jsdom has no Worker) and so the data layer can stay free of worker imports.
 */
import type { PlanInput, PlanResult } from '../contracts';
import { core } from '../core';

export const plannerWorkerApi = {
  plan(input: PlanInput): PlanResult {
    return core.plan(input);
  },
};

export type PlannerWorkerApi = typeof plannerWorkerApi;
