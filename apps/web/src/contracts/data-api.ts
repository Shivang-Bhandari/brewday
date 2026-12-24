import type { BagState, PlanResult, PlanWarning } from './core-api';
import type { LogEntry } from './log';
import type {
  AgeChip, Assignment, Bag, BagStatus, BagStorage, BaseRecord, BrewMethod, DayPlan, Id, ISODate, RoastLevel, Settings, SwapReason,
} from './types';

/** Implemented by wave 1, package 3 (src/data). */
export interface DataHooks {
  useSettings(): Settings | undefined;                 // undefined while loading
  useBags(filter?: { status?: BagStatus[] }): Bag[] | undefined;
  useBag(id: Id): Bag | undefined;
  useBagStates(): BagState[] | undefined;              // non-finished bags with grams left
  useMethods(): BrewMethod[] | undefined;
  useDayPlans(from: ISODate, count: number): DayPlan[] | undefined;   // fills defaults for missing days
  useAssignments(from: ISODate, count: number): Assignment[] | undefined;
  useWarnings(): PlanWarning[] | undefined;            // from the latest plan
  useLog(filter?: { bagId?: Id; since?: ISODate }): LogEntry[] | undefined;
}

export interface DataCommands {
  addBag(input: NewBagInput): Promise<Bag>;
  updateBag(id: Id, patch: Partial<Omit<Bag, keyof BaseRecord>>): Promise<void>;
  setRanks(orderedBagIds: Id[]): Promise<void>;
  logBrewed(date: ISODate, slot: number, bagId: Id): Promise<LogEntry>;
  undoBrewed(brewedEntryId: Id): Promise<void>;
  swap(date: ISODate, slot: number, chosenBagId: Id, reason?: SwapReason): Promise<void>; // logs + locks
  rate(bagId: Id, date: ISODate, thumbs: 'up' | 'down'): Promise<void>;
  correctGrams(bagId: Id, gramsLeft: number): Promise<void>;
  finishBag(bagId: Id): Promise<void>;
  deleteBag(bagId: Id): Promise<void>;                  // the bag, its log entries and its planned cups
  setStorage(bagId: Id, to: BagStorage): Promise<void>;
  setDayPlan(date: ISODate, patch: Partial<Pick<DayPlan, 'busyness' | 'important' | 'brewMinutes'>>): Promise<void>;
  setLock(date: ISODate, slot: number, locked: boolean): Promise<void>;
  updateSettings(patch: Partial<Omit<Settings, keyof BaseRecord>>): Promise<void>;
  upsertMethod(input: { id?: Id; name: string; minutes: number }): Promise<BrewMethod>;
  exportAll(): Promise<Blob>;                           // JSON, versioned
  requestPersistentStorage(): Promise<boolean>;
}

export interface NewBagInput {
  name: string; roaster?: string; roastDate?: ISODate; ageChip?: AgeChip;
  roastLevel?: RoastLevel;      // DEFAULT_ROAST_LEVEL when left out (owner, 2026-12-12)
  storage?: BagStorage; gramsTotal?: number; sourceUrl?: string; methodIds?: Id[];
}

export interface PlannerService {
  /** Reads current data, runs core.plan, saves unlocked assignments. Safe to call often. */
  replan(trigger: 'open' | 'data_changed' | 'day_changed' | 'manual'): Promise<PlanResult>;
}
