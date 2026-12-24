/**
 * DataCommands on Dexie (wave 1 brief sections 3.4 and 3.5).
 *
 * Every write command:
 * - checks its input first and throws DataValidationError or RecordNotFoundError,
 * - runs in one Dexie transaction over every table it touches,
 * - stamps updatedAt (and id and createdAt on new rows) from one clock reading,
 * - only ever adds log rows (deleteBag alone removes some, with their bag),
 * - asks the planner to replan after the transaction commits (the planner debounces).
 */
import type { Table } from 'dexie';

import { DEFAULT_ROAST_LEVEL, diffDays, newId } from '../contracts';
import type {
  Assignment,
  Bag,
  BagStorage,
  BrewMethod,
  CoreApi,
  DataCommands,
  DayPlan,
  Id,
  ISODate,
  ISODateTime,
  LogEntry,
  NewBagInput,
  PlannerService,
  Settings,
} from '../contracts';
import { localDateOf, systemClock, toISODateTime, type Clock } from './clock';
import type { BrewdayDB } from './db';
import { DEFAULT_GRAMS_TOTAL, DEFAULT_SETTINGS, LOCKED_REASON, defaultDayPlan } from './defaults';
import { RecordNotFoundError } from './errors';
import { exportAll } from './export';
import { groupLogByBag, liveBrews } from './logView';
import { assignmentsFrom, getAssignment, slotKey } from './repositories/assignments';
import { activeBags, nextRank, renumberActive, requireBag } from './repositories/bags';
import { getDayPlan } from './repositories/dayPlans';
import { allLog, appendLog, compareLog, deleteEntriesOf } from './repositories/log';
import { listMethods, requireMethod } from './repositories/methods';
import { getSettings, requireSettings } from './repositories/settings';
import {
  check,
  checkAgeChip,
  checkBoolean,
  checkCurve,
  checkDate,
  checkInt,
  checkName,
  checkNonNegative,
  checkPositive,
  checkRegion,
  checkRoastLevel,
  checkSlot,
  checkStorage,
  checkSwapReason,
} from './validate';

export interface DataCommandDeps {
  db: BrewdayDB;
  core: CoreApi;
  planner: Pick<PlannerService, 'replan'>;
  now?: Clock;
  /** Called when the replan a command asked for fails. Default: console.error. */
  onReplanError?: (error: unknown) => void;
}

/** One clock reading per command, so every row it writes gets the same stamp. */
interface Ctx {
  stamp: ISODateTime;
  today: ISODate;
}

type DayPatch = Partial<Pick<DayPlan, 'busyness' | 'important' | 'brewMinutes'>>;

/** Bag fields that only their own command may change, so the log stays the record. */
const GUARDED_BAG_FIELDS = {
  rank: 'setRanks',
  status: 'finishBag',
  storage: 'setStorage',
  frozenDays: 'setStorage',
} as const;

function byName(a: BrewMethod, b: BrewMethod): number {
  return a.name.localeCompare(b.name) || (a.id < b.id ? -1 : 1);
}

/** Methods a bag may use: its methodIds, or every method when that list is empty. */
function methodsForBag(bag: Bag, methods: readonly BrewMethod[]): BrewMethod[] {
  if (bag.methodIds.length === 0) return [...methods];
  return methods.filter((m) => bag.methodIds.includes(m.id));
}

/**
 * The method for a slot the user filled: the default method if it fits the day,
 * otherwise the slowest that fits (as in wave 1 brief 2.5), otherwise the quickest.
 * `allowed` must not be empty.
 */
function pickMethod(
  allowed: readonly BrewMethod[],
  brewMinutes: number,
  defaultMethodId: Id | undefined,
): BrewMethod {
  const fits = allowed.filter((m) => m.minutes <= brewMinutes);
  const preferred = fits.find((m) => m.id === defaultMethodId);
  if (preferred) return preferred;
  if (fits.length > 0) return fits.reduce((best, m) => (m.minutes > best.minutes ? m : best));
  return quickest(allowed);
}

function quickest(methods: readonly BrewMethod[]): BrewMethod {
  return methods.reduce((best, m) => (m.minutes < best.minutes ? m : best));
}

export function createDataCommands(deps: DataCommandDeps): DataCommands {
  const { db, core, planner } = deps;
  const now = deps.now ?? systemClock;
  const onReplanError =
    deps.onReplanError ?? ((error: unknown) => console.error('Replan failed', error));

  function requestReplan(): void {
    void Promise.resolve()
      .then(() => planner.replan('data_changed'))
      .catch(onReplanError);
  }

  /** Runs body in one read-write transaction, then asks for a replan once it has committed. */
  async function write<T>(tables: Table[], body: (ctx: Ctx) => Promise<T>): Promise<T> {
    const stamp = toISODateTime(now());
    const ctx: Ctx = { stamp, today: localDateOf(stamp) };
    // The scope must itself be an async function: Dexie only keeps native awaits inside
    // the transaction when it sees one (a plain arrow returning a promise loses them).
    const result = await db.transaction('rw', tables, async () => body(ctx));
    requestReplan();
    return result;
  }

  function stamped(ctx: Ctx) {
    return { id: newId(), createdAt: ctx.stamp, updatedAt: ctx.stamp, at: ctx.stamp };
  }

  /**
   * Marks a bag finished: a `finished` entry, status 'finished', the other bags renumbered
   * 1..n, and its assignments from today on removed unless a live brew stands on them
   * (the next replan fills those slots).
   */
  async function finishInTx(bag: Bag, ctx: Ctx, at: ISODateTime = ctx.stamp): Promise<void> {
    await appendLog(db, { ...stamped(ctx), at, type: 'finished', bagId: bag.id, rank: bag.rank });
    await db.bags.update(bag.id, { status: 'finished', updatedAt: ctx.stamp });
    await renumberActive(db, ctx.stamp);
    const brewed = new Set(
      liveBrews(await allLog(db))
        .filter((e) => e.bagId === bag.id)
        .map(slotKey),
    );
    const stale = (await assignmentsFrom(db, ctx.today)).filter(
      (a) => a.bagId === bag.id && !brewed.has(slotKey(a)),
    );
    await db.assignments.bulkDelete(stale.map((a) => a.id));
  }

  /** Inserts or updates the stored plan for `date`. Always marks it 'manual'. */
  async function upsertDayPlan(date: ISODate, patch: DayPatch, ctx: Ctx): Promise<void> {
    const existing = await getDayPlan(db, date);
    if (existing) {
      await db.dayPlans.update(existing.id, { ...patch, source: 'manual', updatedAt: ctx.stamp });
      return;
    }
    const base = defaultDayPlan(date, await getSettings(db));
    await db.dayPlans.add({
      ...base,
      ...patch,
      id: newId(),
      createdAt: ctx.stamp,
      updatedAt: ctx.stamp,
      source: 'manual',
    });
  }

  return {
    async addBag(input: NewBagInput): Promise<Bag> {
      checkName(input.name, 'name');
      if (input.roastDate !== undefined) checkDate(input.roastDate, 'roastDate');
      if (input.ageChip !== undefined) checkAgeChip(input.ageChip);
      if (input.roastLevel !== undefined) checkRoastLevel(input.roastLevel);
      if (input.storage !== undefined) checkStorage(input.storage);
      if (input.gramsTotal !== undefined) checkPositive(input.gramsTotal, 'gramsTotal');
      const methodIds = input.methodIds ?? [];
      check(Array.isArray(methodIds), 'methodIds must be a list', 'methodIds');

      return write([db.bags, db.log, db.settings, db.methods], async (ctx) => {
        for (const id of methodIds) await requireMethod(db, id);
        const settings = await requireSettings(db);
        const roastLevel = input.roastLevel ?? DEFAULT_ROAST_LEVEL;
        const freshness = core.defaultCurve(roastLevel);
        const draft: Bag = {
          id: newId(),
          createdAt: ctx.stamp,
          updatedAt: ctx.stamp,
          name: input.name.trim(),
          ...(input.roaster !== undefined && { roaster: input.roaster }),
          ...(input.roastDate !== undefined && { roastDate: input.roastDate }),
          ...(input.ageChip !== undefined && { ageChip: input.ageChip }),
          roastLevel,
          ...(input.sourceUrl !== undefined && { sourceUrl: input.sourceUrl }),
          gramsTotal: input.gramsTotal ?? DEFAULT_GRAMS_TOTAL,
          doseGrams: settings.defaultDoseGrams,
          rank: await nextRank(db),
          methodIds: [...methodIds],
          freshness,
          storage: input.storage ?? 'sealed',
          frozenDays: 0,
          status: 'resting',
        };
        // Unknown age (no roast date, chip 'unknown' or none) counts as rested:
        // holding such a bag back would keep it 'resting' with no way to tell when to stop.
        const age = core.ageDays(draft, ctx.today);
        const bag: Bag = {
          ...draft,
          status: age === null || age >= freshness.restDays ? 'in_rotation' : 'resting',
        };
        await db.bags.add(bag);
        await appendLog(db, {
          ...stamped(ctx),
          type: 'bag_added',
          bagId: bag.id,
          grams: bag.gramsTotal,
        });
        return bag;
      });
    },

    async updateBag(id, patch): Promise<void> {
      for (const [field, command] of Object.entries(GUARDED_BAG_FIELDS)) {
        check(!(field in patch), `Change ${field} with ${command}, not updateBag`, field);
      }
      if ('name' in patch) checkName(patch.name, 'name');
      if ('gramsTotal' in patch) checkPositive(patch.gramsTotal, 'gramsTotal');
      if ('doseGrams' in patch) checkPositive(patch.doseGrams, 'doseGrams');
      if (patch.roastDate !== undefined) checkDate(patch.roastDate, 'roastDate');
      if (patch.ageChip !== undefined) checkAgeChip(patch.ageChip);
      if (patch.roastLevel !== undefined) checkRoastLevel(patch.roastLevel);
      if (patch.region !== undefined) checkRegion(patch.region);
      if (patch.estate !== undefined) checkName(patch.estate, 'estate');
      if (patch.harvestYear !== undefined) checkInt(patch.harvestYear, 1900, 2200, 'harvestYear');
      if (patch.freshness !== undefined) checkCurve(patch.freshness);
      if ('methodIds' in patch) {
        check(Array.isArray(patch.methodIds), 'methodIds must be a list', 'methodIds');
      }

      await write([db.bags, db.methods], async (ctx) => {
        await requireBag(db, id);
        for (const methodId of patch.methodIds ?? []) await requireMethod(db, methodId);
        await db.bags.update(id, { ...patch, updatedAt: ctx.stamp });
      });
    },

    async setRanks(orderedBagIds): Promise<void> {
      check(Array.isArray(orderedBagIds), 'setRanks needs a list of bag ids', 'orderedBagIds');
      check(
        new Set(orderedBagIds).size === orderedBagIds.length,
        'setRanks got the same bag twice',
        'orderedBagIds',
      );
      await write([db.bags], async (ctx) => {
        for (const id of orderedBagIds) {
          const bag = await requireBag(db, id);
          check(bag.status !== 'finished', `Bag ${bag.name} is finished`, 'orderedBagIds');
        }
        const active = await activeBags(db);
        check(
          active.length === orderedBagIds.length,
          `setRanks needs all ${active.length} bags that are not finished, got ${orderedBagIds.length}`,
          'orderedBagIds',
        );
        for (const [i, id] of orderedBagIds.entries()) {
          await db.bags.update(id, { rank: i + 1, updatedAt: ctx.stamp });
        }
      });
    },

    async logBrewed(date, slot, bagId): Promise<LogEntry> {
      checkDate(date, 'date');
      checkSlot(slot);
      return write([db.bags, db.log, db.assignments], async (ctx) => {
        const bag = await requireBag(db, bagId);
        check(bag.status !== 'finished', `Bag ${bag.name} is finished`, 'bagId');
        const entry = await appendLog(db, {
          ...stamped(ctx),
          type: 'brewed' as const,
          bagId,
          date,
          slot,
          grams: bag.doseGrams,
        });

        const assignment = await getAssignment(db, date, slot);
        if (assignment) {
          const changes: Partial<Assignment> = { locked: true, updatedAt: ctx.stamp };
          if (assignment.bagId !== bagId) Object.assign(changes, { bagId, reason: LOCKED_REASON });
          await db.assignments.update(assignment.id, changes);
        }

        // Brewing from a sealed bag opens it. Shares the brew's `at`; undoBrewed relies on that.
        if (bag.storage === 'sealed') {
          await appendLog(db, {
            ...stamped(ctx),
            at: entry.at,
            type: 'storage_changed',
            bagId,
            from: 'sealed',
            to: 'open',
          });
          await db.bags.update(bagId, { storage: 'open', updatedAt: ctx.stamp });
        }

        const bagLog = groupLogByBag(await allLog(db)).get(bagId) ?? [];
        // The auto-finish shares the brew's `at`; undoBrewed relies on that.
        if (core.gramsLeft(bag, bagLog) <= 0) await finishInTx(bag, ctx, entry.at);
        return entry;
      });
    },

    async undoBrewed(brewedEntryId): Promise<void> {
      await write([db.bags, db.log], async (ctx) => {
        const brewed = await db.log.get(brewedEntryId);
        if (!brewed) throw new RecordNotFoundError('log entry', brewedEntryId);
        if (brewed.type !== 'brewed') {
          check(false, 'Only a brewed entry can be undone', 'brewedEntryId');
          return;
        }
        const log = await allLog(db);
        check(
          !log.some((e) => e.type === 'unbrewed' && e.brewedEntryId === brewedEntryId),
          'That brew is already undone',
          'brewedEntryId',
        );
        await appendLog(db, { ...stamped(ctx), type: 'unbrewed', brewedEntryId });

        const bag = await db.bags.get(brewed.bagId);
        if (!bag) return;

        // If this brew opened the bag (same `at`) and no other brew stands, it is sealed again.
        const opened = log.some(
          (e) =>
            e.type === 'storage_changed' &&
            e.bagId === bag.id &&
            e.from === 'sealed' &&
            e.at === brewed.at,
        );
        const others = liveBrews(log).some((e) => e.bagId === bag.id && e.id !== brewed.id);
        if (opened && !others && bag.storage === 'open') {
          await appendLog(db, {
            ...stamped(ctx),
            type: 'storage_changed',
            bagId: bag.id,
            from: 'open',
            to: 'sealed',
          });
          await db.bags.update(bag.id, { storage: 'sealed', updatedAt: ctx.stamp });
        }

        // If the bag's latest finish is the auto-finish of this brew (same `at`), the brew
        // alone finished it: bring the bag back to the place in the ranking it had. A finish
        // logged before ranks were kept has no place, so that bag goes to the end.
        if (bag.status !== 'finished') return;
        const latest = log
          .filter((e) => e.type === 'finished' && e.bagId === bag.id)
          .sort(compareLog)
          .at(-1);
        if (latest?.type === 'finished' && latest.at === brewed.at) {
          await db.bags.update(bag.id, {
            status: 'in_rotation',
            // Half a place up, so it sorts just before the bag that moved into its place.
            rank: latest.rank === undefined ? await nextRank(db) : latest.rank - 0.5,
            updatedAt: ctx.stamp,
          });
          await renumberActive(db, ctx.stamp);
        }
      });
    },

    async swap(date, slot, chosenBagId, reason): Promise<void> {
      checkDate(date, 'date');
      checkSlot(slot);
      if (reason !== undefined) checkSwapReason(reason);

      await write(
        [db.log, db.assignments, db.bags, db.dayPlans, db.methods, db.settings],
        async (ctx) => {
          const assignment = await getAssignment(db, date, slot);
          if (!assignment) throw new RecordNotFoundError('assignment', `${date} slot ${slot}`);
          const chosen = await requireBag(db, chosenBagId);
          check(chosen.status !== 'finished', `Bag ${chosen.name} is finished`, 'chosenBagId');
          check(chosen.storage !== 'frozen', `Bag ${chosen.name} is frozen`, 'chosenBagId');

          await appendLog(db, {
            ...stamped(ctx),
            type: 'swapped',
            date,
            slot,
            recommendedBagId: assignment.bagId,
            chosenBagId,
            ...(reason !== undefined && { reason }),
          });

          const allowed = methodsForBag(chosen, await listMethods(db)).sort(byName);
          check(allowed.length > 0, `Bag ${chosen.name} has no brew method`, 'chosenBagId');
          const settings = await getSettings(db);
          const day = (await getDayPlan(db, date)) ?? defaultDayPlan(date, settings);
          let method: BrewMethod;
          if (reason === 'no_time') {
            // The quickest method the chosen bag allows; the day's time drops to fit it.
            method = quickest(allowed);
            if (method.minutes < day.brewMinutes) {
              await upsertDayPlan(date, { brewMinutes: method.minutes }, ctx);
            }
          } else {
            method =
              allowed.find((m) => m.id === assignment.methodId) ??
              pickMethod(allowed, day.brewMinutes, settings?.defaultMethodId);
          }

          await db.assignments.update(assignment.id, {
            bagId: chosenBagId,
            methodId: method.id,
            locked: true,
            reason: LOCKED_REASON,
            updatedAt: ctx.stamp,
          });

          if (reason === 'ran_out' && assignment.bagId !== chosenBagId) {
            const recommended = await db.bags.get(assignment.bagId);
            if (recommended && recommended.status !== 'finished') {
              await finishInTx(recommended, ctx);
            }
          }
        },
      );
    },

    async rate(bagId, date, thumbs): Promise<void> {
      checkDate(date, 'date');
      check(thumbs === 'up' || thumbs === 'down', 'thumbs must be up or down', 'thumbs');
      await write([db.bags, db.log], async (ctx) => {
        await requireBag(db, bagId);
        await appendLog(db, { ...stamped(ctx), type: 'rated', bagId, date, thumbs });
      });
    },

    async correctGrams(bagId, gramsLeft): Promise<void> {
      checkNonNegative(gramsLeft, 'gramsLeft');
      await write([db.bags, db.log], async (ctx) => {
        await requireBag(db, bagId);
        await appendLog(db, { ...stamped(ctx), type: 'grams_corrected', bagId, gramsLeft });
      });
    },

    async finishBag(bagId): Promise<void> {
      await write([db.bags, db.log, db.assignments], async (ctx) => {
        const bag = await requireBag(db, bagId);
        if (bag.status === 'finished') return; // already finished: nothing new to record
        await finishInTx(bag, ctx);
      });
    },

    async deleteBag(bagId): Promise<void> {
      await write([db.bags, db.log, db.assignments], async (ctx) => {
        await requireBag(db, bagId);
        await deleteEntriesOf(db, bagId);
        const planned = await db.assignments.filter((a) => a.bagId === bagId).primaryKeys();
        await db.assignments.bulkDelete(planned);
        await db.bags.delete(bagId);
        await renumberActive(db, ctx.stamp);
      });
    },

    async setStorage(bagId, to: BagStorage): Promise<void> {
      checkStorage(to);
      await write([db.bags, db.log], async (ctx) => {
        const bag = await requireBag(db, bagId);
        if (bag.storage === to) return;
        let frozenDays = bag.frozenDays;
        if (bag.storage === 'frozen') {
          // The freeze started at the latest move into 'frozen', or when the bag was added.
          const bagLog = (await allLog(db)).filter((e) => 'bagId' in e && e.bagId === bagId);
          const frozeAt =
            bagLog.filter((e) => e.type === 'storage_changed' && e.to === 'frozen').at(-1)?.at ??
            bagLog.find((e) => e.type === 'bag_added')?.at ??
            bag.createdAt;
          frozenDays += Math.max(0, diffDays(ctx.today, localDateOf(frozeAt)));
        }
        await appendLog(db, {
          ...stamped(ctx),
          type: 'storage_changed',
          bagId,
          from: bag.storage,
          to,
        });
        await db.bags.update(bagId, { storage: to, frozenDays, updatedAt: ctx.stamp });
      });
    },

    async setDayPlan(date, patch): Promise<void> {
      checkDate(date, 'date');
      if (patch.busyness !== undefined) checkInt(patch.busyness, 1, 5, 'busyness');
      if (patch.important !== undefined) checkBoolean(patch.important, 'important');
      if (patch.brewMinutes !== undefined) checkNonNegative(patch.brewMinutes, 'brewMinutes');
      await write([db.dayPlans, db.settings], (ctx) => upsertDayPlan(date, patch, ctx));
    },

    async setLock(date, slot, locked): Promise<void> {
      checkDate(date, 'date');
      checkSlot(slot);
      checkBoolean(locked, 'locked');
      await write([db.assignments], async (ctx) => {
        const assignment = await getAssignment(db, date, slot);
        if (!assignment) throw new RecordNotFoundError('assignment', `${date} slot ${slot}`);
        await db.assignments.update(assignment.id, { locked, updatedAt: ctx.stamp });
      });
    },

    async updateSettings(patch): Promise<void> {
      if (patch.planDays !== undefined) checkInt(patch.planDays, 1, 28, 'planDays');
      if (patch.cupsPerDay !== undefined) checkInt(patch.cupsPerDay, 1, 3, 'cupsPerDay');
      if (patch.maxBagsInRotation !== undefined) {
        checkInt(patch.maxBagsInRotation, 1, 100, 'maxBagsInRotation');
      }
      if (patch.noRepeatGap !== undefined) checkInt(patch.noRepeatGap, 0, 100, 'noRepeatGap');
      if (patch.varietyWeight !== undefined) {
        checkNonNegative(patch.varietyWeight, 'varietyWeight');
        check(patch.varietyWeight <= 1, 'varietyWeight must be 1 or less', 'varietyWeight');
      }
      if (patch.defaultBrewMinutes !== undefined) {
        checkPositive(patch.defaultBrewMinutes, 'defaultBrewMinutes');
      }
      if (patch.defaultDoseGrams !== undefined) {
        checkPositive(patch.defaultDoseGrams, 'defaultDoseGrams');
      }
      if (patch.onboardingDone !== undefined) checkBoolean(patch.onboardingDone, 'onboardingDone');

      await write([db.settings, db.methods], async (ctx) => {
        if (patch.defaultMethodId !== undefined) await requireMethod(db, patch.defaultMethodId);
        const current = await getSettings(db);
        if (current) {
          await db.settings.update(current.id, { ...patch, updatedAt: ctx.stamp });
          return;
        }
        const row: Settings = {
          ...DEFAULT_SETTINGS,
          ...patch,
          id: newId(),
          createdAt: ctx.stamp,
          updatedAt: ctx.stamp,
        };
        await db.settings.add(row);
      });
    },

    async upsertMethod(input): Promise<BrewMethod> {
      checkName(input.name, 'name');
      checkPositive(input.minutes, 'minutes');
      return write([db.methods], async (ctx) => {
        if (input.id !== undefined) {
          const existing = await requireMethod(db, input.id);
          const updated: BrewMethod = {
            ...existing,
            name: input.name.trim(),
            minutes: input.minutes,
            updatedAt: ctx.stamp,
          };
          await db.methods.put(updated);
          return updated;
        }
        const created: BrewMethod = {
          id: newId(),
          createdAt: ctx.stamp,
          updatedAt: ctx.stamp,
          name: input.name.trim(),
          minutes: input.minutes,
        };
        await db.methods.add(created);
        return created;
      });
    },

    exportAll(): Promise<Blob> {
      return exportAll(db, now);
    },

    async requestPersistentStorage(): Promise<boolean> {
      const storage = typeof navigator === 'undefined' ? undefined : navigator.storage;
      if (!storage || typeof storage.persist !== 'function') return false;
      try {
        return await storage.persist();
      } catch {
        return false;
      }
    },
  };
}
