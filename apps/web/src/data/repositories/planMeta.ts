import type { PlanWarning } from '../../contracts';
import { PLAN_META_ID, type BrewdayDB, type PlanMeta } from '../db';

export function getPlanMeta(db: BrewdayDB): Promise<PlanMeta | undefined> {
  return db.planMeta.get(PLAN_META_ID);
}

export async function getWarnings(db: BrewdayDB): Promise<PlanWarning[]> {
  return (await getPlanMeta(db))?.warnings ?? [];
}

export async function putPlanMeta(db: BrewdayDB, meta: Omit<PlanMeta, 'id'>): Promise<void> {
  await db.planMeta.put({ id: PLAN_META_ID, ...meta });
}
