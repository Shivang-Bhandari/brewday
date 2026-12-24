/*
 * Reads everything the Today screen shows through the data hooks and shapes it for the
 * screen. Returns undefined until every hook has loaded, so the screen can wrap the result
 * in <Loaded> and never show an empty state while data loads. Nothing here is stored: the
 * view is rebuilt from the live queries on every render.
 */
import { useEffect, useState } from 'react';

import { addDays, todayLocal } from '../../../contracts';
import type {
  Assignment,
  Bag,
  BagState,
  BrewMethod,
  DayPlan,
  Id,
  ISODate,
  LogEntry,
  PlanWarning,
} from '../../../contracts';
import { useTodayDeps } from './deps';

/** Why a cup has no pick. */
export type SlotGap = 'runs_out' | 'no_time' | 'none';

export interface SlotView {
  slot: number;
  /** The stored pick for this cup, if the planner (or the user) filled it. */
  assignment: Assignment | undefined;
  /** The bag to show: the brewed one if the cup is brewed, else the assigned one. */
  bag: Bag | undefined;
  /** Grams and doses left; undefined once the bag is finished. */
  state: BagState | undefined;
  method: BrewMethod | undefined;
  /** The live 'brewed' log entry for this cup, if it was brewed and not undone. */
  brewEntryId: Id | undefined;
  /** The rating given today for the shown bag, if any. */
  rated: 'up' | 'down' | undefined;
  /** Why the cup is empty, when it has no assignment. */
  gap: SlotGap;
}

export interface TodayView {
  today: ISODate;
  tomorrow: ISODate;
  cupsPerDay: number;
  /** How today is set in the schedule: how heavy it is and the minutes there are to brew. */
  day: Pick<DayPlan, 'busyness' | 'important' | 'brewMinutes'>;
  slots: SlotView[];
  /** Tomorrow's picks, in slot order, as bag and method names. */
  tomorrowPicks: { bagName: string; methodName: string | undefined }[];
  /** Warnings not already shown on a cup. */
  warnings: PlanWarning[];
  /** Every non-finished bag is gone. */
  noBags: boolean;
  bagName: (id: Id) => string | undefined;
  /** Bags the user can swap a cup to, and the ones that cannot be used today. */
  swapOptions: (slot: SlotView) => SwapOptions;
}

/** Why a bag cannot be swapped in today. */
export type SwapBlock = 'frozen' | 'no_time';

/** The bags for the swap sheet, each group in rank order. */
export interface SwapOptions {
  /** Rested bags that fit today's brew time. */
  ready: BagState[];
  /** Still resting. The person may want one anyway, and the planner may use one too. */
  resting: BagState[];
  /** Shown with the reason, so no coffee goes missing without a word. */
  blocked: { state: BagState; why: SwapBlock }[];
}

/** Milliseconds from `at` until just after the next local midnight (at least one second). */
function msUntilNextLocalMidnight(at: Date): number {
  const next = new Date(at.getFullYear(), at.getMonth(), at.getDate() + 1, 0, 0, 1);
  return Math.max(1_000, next.getTime() - at.getTime());
}

/**
 * Today's date from the injected clock, refreshed when the page becomes visible again and
 * at local midnight, so an app left open shows the new day without a reload.
 */
export function useToday(now: () => Date): ISODate {
  const [today, setToday] = useState(() => todayLocal(now()));
  useEffect(() => {
    const refresh = () => setToday(todayLocal(now()));
    const check = () => {
      if (document.visibilityState === 'visible') refresh();
    };
    let timer: ReturnType<typeof setTimeout>;
    const schedule = () => {
      timer = setTimeout(() => {
        refresh();
        schedule();
      }, msUntilNextLocalMidnight(now()));
    };
    schedule();
    document.addEventListener('visibilitychange', check);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', check);
    };
  }, [now]);
  return today;
}

/** Brewed entries for `date` that were not undone, the latest per slot. */
function liveBrewsOn(
  log: LogEntry[],
  date: ISODate,
): Map<number, Extract<LogEntry, { type: 'brewed' }>> {
  const undone = new Set<Id>();
  for (const e of log) if (e.type === 'unbrewed') undone.add(e.brewedEntryId);
  const bySlot = new Map<number, Extract<LogEntry, { type: 'brewed' }>>();
  for (const e of log) {
    if (e.type !== 'brewed' || e.date !== date || undone.has(e.id)) continue;
    const prev = bySlot.get(e.slot);
    if (!prev || prev.at <= e.at) bySlot.set(e.slot, e);
  }
  return bySlot;
}

/** Methods a bag may use: its methodIds, or every method when that list is empty. */
function methodsFor(bag: Bag, methods: readonly BrewMethod[]): BrewMethod[] {
  return bag.methodIds.length === 0
    ? [...methods]
    : methods.filter((m) => bag.methodIds.includes(m.id));
}

export function useTodayView(): TodayView | undefined {
  const { hooks, now } = useTodayDeps();
  const today = useToday(now);
  const tomorrow = addDays(today, 1);

  const settings = hooks.useSettings();
  const bags = hooks.useBags();
  const bagStates = hooks.useBagStates();
  const methods = hooks.useMethods();
  const dayPlans = hooks.useDayPlans(today, 1);
  const assignments = hooks.useAssignments(today, 2);
  const warnings = hooks.useWarnings();
  const log = hooks.useLog({ since: today });

  if (
    settings === undefined ||
    bags === undefined ||
    bagStates === undefined ||
    methods === undefined ||
    dayPlans === undefined ||
    assignments === undefined ||
    warnings === undefined ||
    log === undefined
  ) {
    return undefined;
  }

  const bagById = new Map(bags.map((b) => [b.id, b]));
  const stateById = new Map(bagStates.map((s) => [s.bag.id, s]));
  const methodById = new Map(methods.map((m) => [m.id, m]));
  const brews = liveBrewsOn(log, today);
  const ratings = new Map<Id, 'up' | 'down'>();
  for (const e of log) if (e.type === 'rated' && e.date === today) ratings.set(e.bagId, e.thumbs);
  const brewMinutes = dayPlans[0]?.brewMinutes ?? settings.defaultBrewMinutes;
  const day = {
    busyness: dayPlans[0]?.busyness ?? 3,
    important: dayPlans[0]?.important ?? false,
    brewMinutes,
  } as const;

  const todayRows = assignments.filter((a) => a.date === today);
  const slots: SlotView[] = Array.from({ length: settings.cupsPerDay }, (_, slot) => {
    const assignment = todayRows.find((a) => a.slot === slot);
    const brew = brews.get(slot);
    const bagId = brew?.bagId ?? assignment?.bagId;
    const bag = bagId === undefined ? undefined : bagById.get(bagId);
    let gap: SlotGap = 'none';
    if (!assignment) {
      if (warnings.some((w) => w.type === 'no_time' && w.date === today && w.slot === slot)) {
        gap = 'no_time';
      } else if (warnings.some((w) => w.type === 'runs_out' && w.date === today)) {
        gap = 'runs_out';
      }
    }
    return {
      slot,
      assignment,
      bag,
      state: bagId === undefined ? undefined : stateById.get(bagId),
      method: assignment ? methodById.get(assignment.methodId) : undefined,
      brewEntryId: brew?.id,
      rated: bagId === undefined ? undefined : ratings.get(bagId),
      gap,
    };
  });

  const tomorrowPicks = assignments
    .filter((a) => a.date === tomorrow && a.slot < settings.cupsPerDay)
    .sort((a, b) => a.slot - b.slot)
    .flatMap((a) => {
      const bag = bagById.get(a.bagId);
      return bag ? [{ bagName: bag.name, methodName: methodById.get(a.methodId)?.name }] : [];
    });

  // Today's gaps are told on the cup itself, so the banners skip them.
  const shown = warnings.filter(
    (w) => !((w.type === 'runs_out' || w.type === 'no_time') && w.date === today),
  );

  const swapOptions = (slot: SlotView): SwapOptions => {
    const current = slot.assignment?.bagId;
    const options: SwapOptions = { ready: [], resting: [], blocked: [] };
    // The planner prefers higher-ranked bags. Ranks are unique among bags that are not
    // finished, so rank alone gives the order and freshness never has to break a tie.
    const others = bagStates
      .filter((s) => s.bag.id !== current && s.bag.status !== 'finished' && s.dosesLeft > 0)
      .sort((a, b) => a.bag.rank - b.bag.rank);
    for (const state of others) {
      if (state.bag.storage === 'frozen') options.blocked.push({ state, why: 'frozen' });
      else if (!methodsFor(state.bag, methods).some((m) => m.minutes <= brewMinutes)) {
        options.blocked.push({ state, why: 'no_time' });
      } else if (state.bag.status === 'resting') options.resting.push(state);
      else options.ready.push(state);
    }
    return options;
  };

  return {
    today,
    tomorrow,
    cupsPerDay: settings.cupsPerDay,
    day,
    slots,
    tomorrowPicks,
    warnings: shown,
    noBags: bagStates.length === 0,
    bagName: (id) => bagById.get(id)?.name,
    swapOptions,
  };
}
