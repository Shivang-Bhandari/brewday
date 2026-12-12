/**
 * DataHooks (wave 1 brief section 3.7). Each hook is one useLiveQuery call and returns
 * undefined while loading. Never turn undefined into an empty list: screens use the
 * difference to show a skeleton instead of an empty state.
 */
import { useLiveQuery } from 'dexie-react-hooks';

import { addDays, todayLocal } from '../contracts';
import type { BagStatus, CoreApi, DataHooks, ISODate } from '../contracts';
import { localDateOf, systemClock, type Clock } from './clock';
import type { BrewdayDB } from './db';
import { defaultDayPlan } from './defaults';
import { entriesForBag, groupLogByBag, toBagState } from './logView';
import { assignmentsBetween } from './repositories/assignments';
import { activeBags, listBags } from './repositories/bags';
import { dayPlansBetween } from './repositories/dayPlans';
import { allLog } from './repositories/log';
import { listMethods } from './repositories/methods';
import { getWarnings } from './repositories/planMeta';
import { getSettings } from './repositories/settings';

export interface DataHookDeps {
  db: BrewdayDB;
  core: CoreApi;
  now?: Clock;
}

/** A dependency key for a status filter, so a new array with the same statuses does not re-query. */
function statusKey(statuses: readonly BagStatus[] | undefined): string {
  return statuses ? [...statuses].sort().join(',') : '*';
}

export function createDataHooks(deps: DataHookDeps): DataHooks {
  const { db, core } = deps;
  const now = deps.now ?? systemClock;

  return {
    useSettings() {
      return useLiveQuery(() => getSettings(db), []);
    },

    useBags(filter) {
      const statuses = filter?.status;
      return useLiveQuery(() => listBags(db, statuses), [statusKey(statuses)]);
    },

    useBag(id) {
      return useLiveQuery(() => db.bags.get(id), [id]);
    },

    useBagStates() {
      // ageDays depends on today, so the query re-runs when the date changes.
      const today = todayLocal(now());
      return useLiveQuery(async () => {
        const bags = await activeBags(db);
        const byBag = groupLogByBag(await allLog(db)); // the log, read once
        return bags.map((b) => toBagState(core, b, byBag.get(b.id) ?? [], today));
      }, [today]);
    },

    useMethods() {
      return useLiveQuery(() => listMethods(db), []);
    },

    useDayPlans(from, count) {
      return useLiveQuery(async () => {
        if (count <= 0) return [];
        const settings = await getSettings(db);
        const stored = new Map(
          (await dayPlansBetween(db, from, addDays(from, count - 1))).map((d) => [d.date, d]),
        );
        return Array.from({ length: count }, (_, i) => {
          const date = addDays(from, i);
          return stored.get(date) ?? defaultDayPlan(date, settings);
        });
      }, [from, count]);
    },

    useAssignments(from, count) {
      return useLiveQuery(
        async () => (count <= 0 ? [] : assignmentsBetween(db, from, addDays(from, count - 1))),
        [from, count],
      );
    },

    useWarnings() {
      return useLiveQuery(() => getWarnings(db), []);
    },

    useLog(filter) {
      const bagId = filter?.bagId;
      const since: ISODate | undefined = filter?.since;
      return useLiveQuery(async () => {
        const log = await allLog(db);
        const forBag = bagId === undefined ? log : entriesForBag(log, bagId);
        return since === undefined ? forBag : forBag.filter((e) => localDateOf(e.at) >= since);
      }, [bagId, since]);
    },
  };
}
