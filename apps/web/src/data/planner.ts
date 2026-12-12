/**
 * PlannerService. Wave 0 stub.
 * Wave 1, package 3 implements createPlannerService(core, db) (docs/briefs/wave-1.md section 3.6).
 * Wave 3 changes only runPlan, to call the planner Web Worker.
 */
import { NotImplementedError } from '../contracts';
import type { CoreApi, PlanInput, PlannerService, PlanResult } from '../contracts';
import type { BrewdayDB } from './db';

/** The single place core.plan is called, so wave 3 can move it into a worker. */
export function runPlan(_input: PlanInput): Promise<PlanResult> {
  throw new NotImplementedError('data.runPlan');
}

export function createPlannerService(_core: CoreApi, _db: BrewdayDB): PlannerService {
  return {
    replan: () => {
      throw new NotImplementedError('planner.replan');
    },
  };
}
