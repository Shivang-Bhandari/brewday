/**
 * PlannerService (wave 1 brief section 3.6).
 *
 * replan reads everything the core needs, runs the plan through runPlan, then in one
 * transaction replaces the unlocked assignments from today on and writes planMeta.
 * It never touches assignments before today or locked ones, and a failed plan leaves
 * the stored plan as it was.
 *
 * Calls are serialised: at most one plan runs at a time, and calls that arrive while
 * one runs share a single follow-up run. 'data_changed' is debounced (300 ms), so a
 * burst of commands costs one plan.
 */
import { addDays, newId, todayLocal } from '../contracts';
import type { Assignment, CoreApi, PlanInput, PlannerService, PlanResult } from '../contracts';
import { systemClock, toISODateTime, type Clock } from './clock';
import type { BrewdayDB } from './db';
import { defaultDayPlan } from './defaults';
import { groupLogByBag, liveBrews, toBagState } from './logView';
import { assignmentsBetween, slotKey } from './repositories/assignments';
import { activeBags } from './repositories/bags';
import { dayPlansBetween } from './repositories/dayPlans';
import { allLog } from './repositories/log';
import { listMethods } from './repositories/methods';
import { putPlanMeta } from './repositories/planMeta';
import { requireSettings } from './repositories/settings';

export const REPLAN_DEBOUNCE_MS = 300;

type Trigger = Parameters<PlannerService['replan']>[0];

/**
 * The single place core.plan is called, so wave 3 can move it into a Web Worker by
 * changing this function's body. Always async; a throw becomes a rejection.
 */
export function runPlan(input: PlanInput, core: CoreApi): Promise<PlanResult> {
  return new Promise((resolve) => resolve(core.plan(input)));
}

export interface PlannerServiceOptions {
  now?: Clock;
  debounceMs?: number;
  /** Stands in for runPlan. Tests use it to hold a run open or make it fail. */
  run?: (input: PlanInput, core: CoreApi) => Promise<PlanResult>;
}

/** What replan reads: the core's input, plus the slots a kept locked row already holds. */
export interface PlanRead {
  input: PlanInput;
  /** Slots (date#slot) inside the window held by a locked row the core is not told about. */
  held: Set<string>;
}

/** Reads the planner's input for the window starting `today`, in one read transaction. */
export async function readPlanInput(
  core: CoreApi,
  db: BrewdayDB,
  today: string,
): Promise<PlanRead> {
  return db.transaction(
    'r',
    [db.settings, db.methods, db.bags, db.log, db.dayPlans, db.assignments],
    async () => {
      const settings = await requireSettings(db);
      const end = addDays(today, settings.planDays - 1);
      const methods = await listMethods(db);
      const bags = await activeBags(db);
      const log = await allLog(db);
      const byBag = groupLogByBag(log);
      const bagStates = bags.map((b) => toBagState(core, b, byBag.get(b.id) ?? [], today));
      const stored = new Map((await dayPlansBetween(db, today, end)).map((d) => [d.date, d]));
      const days = Array.from({ length: settings.planDays }, (_, i) => {
        const date = addDays(today, i);
        return stored.get(date) ?? defaultDayPlan(date, settings);
      });

      // Locked rows go to the core only when their bag is still in play and the slot
      // exists; any other locked row (say, today's brew that finished its bag) stays
      // stored and keeps its slot, which the core is then not allowed to fill.
      const activeIds = new Set(bags.map((b) => b.id));
      const lockedRows = (await assignmentsBetween(db, today, end)).filter((a) => a.locked);
      const locked: Assignment[] = [];
      const held = new Set<string>();
      for (const a of lockedRows) {
        if (activeIds.has(a.bagId) && a.slot < settings.cupsPerDay) locked.push(a);
        else held.add(slotKey(a));
      }

      // The core spends a dose for every locked slot. A locked slot that was already
      // brewed has had its grams taken off the bag by the log, so add them back here;
      // otherwise that brew is counted twice and the bag runs out a dose early.
      const brewedGrams = new Map<string, number>();
      for (const e of liveBrews(log)) {
        const key = `${e.bagId}@${slotKey(e)}`;
        brewedGrams.set(key, (brewedGrams.get(key) ?? 0) + e.grams);
      }
      const giveBack = new Map<string, number>();
      for (const a of locked) {
        const grams = brewedGrams.get(`${a.bagId}@${slotKey(a)}`);
        if (grams) giveBack.set(a.bagId, (giveBack.get(a.bagId) ?? 0) + grams);
      }
      const adjusted = bagStates.map((s) => {
        const extra = giveBack.get(s.bag.id);
        if (!extra) return s;
        const gramsLeft = s.gramsLeft + extra;
        const dosesLeft = s.bag.doseGrams > 0 ? Math.floor(gramsLeft / s.bag.doseGrams) : 0;
        return { ...s, gramsLeft, dosesLeft };
      });

      return { input: { today, days, bags: adjusted, methods, locked, settings }, held };
    },
  );
}

/**
 * Replaces unlocked assignments from today on with the plan's slots and writes planMeta,
 * in one transaction. Slots before today, locked slots and slots a locked row holds are
 * never written, even if the core returns them.
 */
export async function savePlan(
  db: BrewdayDB,
  result: PlanResult,
  today: string,
  stamp: string,
): Promise<void> {
  await db.transaction('rw', [db.assignments, db.planMeta], async () => {
    const future = await db.assignments.where('date').aboveOrEqual(today).toArray();
    // Read locks again here: a command may have locked a slot while the plan ran.
    const taken = new Set(future.filter((a) => a.locked).map(slotKey));
    await db.assignments.bulkDelete(future.filter((a) => !a.locked).map((a) => a.id));
    const rows: Assignment[] = [];
    for (const s of result.slots) {
      const key = slotKey(s);
      if (s.locked || s.date < today || taken.has(key)) continue;
      taken.add(key);
      rows.push({
        id: newId(),
        createdAt: stamp,
        updatedAt: stamp,
        date: s.date,
        slot: s.slot,
        bagId: s.bagId,
        methodId: s.methodId,
        locked: false,
        reason: s.reason,
        generatedAt: stamp,
      });
    }
    await db.assignments.bulkAdd(rows);
    await putPlanMeta(db, { warnings: result.warnings, score: result.score, generatedAt: stamp });
  });
}

interface Deferred<T> {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (reason: unknown) => void;
}

function deferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

export function createPlannerService(
  core: CoreApi,
  db: BrewdayDB,
  options: PlannerServiceOptions = {},
): PlannerService {
  const now = options.now ?? systemClock;
  const debounceMs = options.debounceMs ?? REPLAN_DEBOUNCE_MS;
  const run = options.run ?? runPlan;

  let running: Promise<PlanResult> | null = null;
  let followUp: Deferred<PlanResult> | null = null;
  let debounced: Deferred<PlanResult> | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;

  async function execute(): Promise<PlanResult> {
    const at = now();
    const today = todayLocal(at);
    const { input, held } = await readPlanInput(core, db, today);
    const result = await run(input, core);
    const kept =
      held.size === 0
        ? result
        : { ...result, slots: result.slots.filter((s) => !held.has(slotKey(s))) };
    await savePlan(db, kept, today, toISODateTime(at));
    return kept;
  }

  /** Starts a run now, or joins the one follow-up run queued behind the current one. */
  function schedule(): Promise<PlanResult> {
    if (running) {
      followUp ??= deferred<PlanResult>();
      return followUp.promise;
    }
    const current = execute().finally(() => {
      running = null;
      const next = followUp;
      followUp = null;
      if (next) schedule().then(next.resolve, next.reject);
    });
    running = current;
    return current;
  }

  return {
    replan(trigger: Trigger): Promise<PlanResult> {
      if (trigger !== 'data_changed') return schedule();
      const pending = (debounced ??= deferred<PlanResult>());
      clearTimeout(timer);
      timer = setTimeout(() => {
        debounced = null;
        schedule().then(pending.resolve, pending.reject);
      }, debounceMs);
      return pending.promise;
    },
  };
}
