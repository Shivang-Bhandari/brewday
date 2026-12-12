import type { DayPlan, ISODate } from '../../contracts';
import type { BrewdayDB } from '../db';

export function getDayPlan(db: BrewdayDB, date: ISODate): Promise<DayPlan | undefined> {
  return db.dayPlans.where('date').equals(date).first();
}

/** Stored day plans from `from` to `to`, both included, by date. */
export function dayPlansBetween(db: BrewdayDB, from: ISODate, to: ISODate): Promise<DayPlan[]> {
  return db.dayPlans.where('date').between(from, to, true, true).sortBy('date');
}
