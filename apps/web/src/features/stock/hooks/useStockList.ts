/*
 * Everything the stock list shows, from four data hooks, grouped for the screen.
 * Returns undefined until every hook has loaded, so the screen can wrap it in <Loaded>.
 */
import type { Bag, BagState, ISODateTime, LogEntry, PlanWarning } from '../../../contracts';
import { brewedCups, regionStamps } from '../../../core';
import { useStockDeps } from './stockDeps';

export interface StockRow {
  bag: Bag;
  /** Undefined for finished bags. */
  dosesLeft?: number;
  /** Age in days today, or null when the roast date is unknown. Undefined for finished bags. */
  ageDays?: number | null;
  /** Doses that may go stale, from the latest plan's will_go_stale warning. */
  dosesWasted?: number;
  /** When a finished bag was finished, from its last `finished` log entry. */
  finishedAt?: ISODateTime;
}

export interface StockList {
  total: number;
  /** Regions stamped in the Kaapi passport so far. */
  regionsBrewed: number;
  active: StockRow[];
  frozen: StockRow[];
  finished: StockRow[];
}

export function groupStock(
  bags: readonly Bag[],
  states: readonly BagState[],
  warnings: readonly PlanWarning[],
  log: readonly LogEntry[],
): StockList {
  const live = new Map(states.map((s) => [s.bag.id, s]));
  const stale = new Map<string, number>();
  for (const w of warnings) if (w.type === 'will_go_stale') stale.set(w.bagId, w.dosesWasted);
  const finishedAt = new Map<string, ISODateTime>();
  for (const e of log) {
    if (e.type === 'finished') {
      const prev = finishedAt.get(e.bagId);
      if (!prev || Date.parse(e.at) > Date.parse(prev)) finishedAt.set(e.bagId, e.at);
    }
  }

  const row = (bag: Bag): StockRow => {
    const r: StockRow = { bag };
    const s = live.get(bag.id);
    if (s) {
      r.dosesLeft = s.dosesLeft;
      r.ageDays = s.ageDays;
    }
    const w = stale.get(bag.id);
    if (w !== undefined) r.dosesWasted = w;
    const f = finishedAt.get(bag.id);
    if (f !== undefined) r.finishedAt = f;
    return r;
  };

  const byRank = (a: Bag, b: Bag) => a.rank - b.rank || a.name.localeCompare(b.name);
  const unfinished = bags.filter((b) => b.status !== 'finished').sort(byRank);
  const done = bags
    .filter((b) => b.status === 'finished')
    .map(row)
    .sort((a, b) => Date.parse(b.finishedAt ?? '0') - Date.parse(a.finishedAt ?? '0'));

  return {
    total: bags.length,
    regionsBrewed: regionStamps(bags, brewedCups(log, [])).length,
    active: unfinished.filter((b) => b.storage !== 'frozen').map(row),
    frozen: unfinished.filter((b) => b.storage === 'frozen').map(row),
    finished: done,
  };
}

export function useStockList(): StockList | undefined {
  const { useBags, useBagStates, useWarnings, useLog } = useStockDeps();
  const bags = useBags();
  const states = useBagStates();
  const warnings = useWarnings();
  const log = useLog();
  if (!bags || !states || !warnings || !log) return undefined;
  return groupStock(bags, states, warnings, log);
}
