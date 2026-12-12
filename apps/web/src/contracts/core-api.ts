import type { LogEntry } from './log';
import type { AgeChip, Assignment, Bag, BrewMethod, DayPlan, FreshnessCurve, Id, ISODate, Settings } from './types';

/** Implemented by wave 1, package 2 (src/core). */
export interface BagState { bag: Bag; gramsLeft: number; dosesLeft: number; ageDays: number | null }

export interface PlanInput {
  today: ISODate;
  days: DayPlan[];              // exactly settings.planDays entries, from today
  bags: BagState[];             // non-finished bags only
  methods: BrewMethod[];
  locked: Assignment[];         // fixed; plan around them
  settings: Settings;
}

export type PlanWarning =
  | { type: 'will_go_stale'; bagId: Id; dosesWasted: number }
  | { type: 'runs_out'; date: ISODate }                          // no bag can fill a slot
  | { type: 'no_time'; date: ISODate; slot: number }              // no bag's method fits brewMinutes
  | { type: 'small_rotation'; bagCount: number };                 // fewer than 2 bags

export interface PlannedSlot { date: ISODate; slot: number; bagId: Id; methodId: Id; reason: string; locked: boolean }
export interface PlanResult { slots: PlannedSlot[]; warnings: PlanWarning[]; score: number }

export interface CoreApi {
  defaultCurve(roastLevel?: Bag['roastLevel']): FreshnessCurve;
  estimateRoastDate(chip: AgeChip, today: ISODate): ISODate | null;
  ageDays(bag: Bag, today: ISODate): number | null;
  freshnessFactor(bag: Bag, onDate: ISODate, today: ISODate): number;   // 0 to 1
  dayWeight(day: DayPlan): number;                                      // 0 to 1
  gramsLeft(bag: Bag, log: LogEntry[]): number;                         // never below 0
  plan(input: PlanInput): PlanResult;                                   // deterministic
}
