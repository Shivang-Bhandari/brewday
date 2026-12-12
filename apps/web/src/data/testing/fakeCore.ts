/**
 * A small, honest CoreApi for data-layer tests (wave 1 brief section 3.6). The real core
 * is built in parallel by package 2, so these tests never depend on it.
 *
 * The pure functions follow the brief's rules closely enough for the data layer's needs
 * (gramsLeft walks the log as section 2.4 says). plan() is a deliberately dumb
 * round-robin: locked slots first, then active non-frozen bags in rank order. Every
 * plan() input is recorded in `planCalls`.
 */
import { addDays, diffDays } from '../../contracts';
import type {
  AgeChip,
  Bag,
  CoreApi,
  FreshnessCurve,
  ISODate,
  LogEntry,
  PlanInput,
  PlannedSlot,
  PlanResult,
} from '../../contracts';

const CURVES: Record<'light' | 'medium' | 'dark', FreshnessCurve> = {
  light: { restDays: 7, peakEndDay: 35, fadeEndDay: 56, floor: 0.3 },
  medium: { restDays: 5, peakEndDay: 28, fadeEndDay: 49, floor: 0.3 },
  dark: { restDays: 3, peakEndDay: 21, fadeEndDay: 42, floor: 0.3 },
};

const CHIP_DAYS: Record<AgeChip, number | null> = {
  this_week: 4,
  two_weeks: 14,
  three_to_four_weeks: 24,
  older: 42,
  unknown: null,
};

export const FAKE_REASON = 'Fake core picked this.';

export function fakeGramsLeft(bag: Bag, log: LogEntry[]): number {
  const sorted = [...log].sort((a, b) => a.at.localeCompare(b.at) || a.id.localeCompare(b.id));
  const undone = new Set<string>();
  const brewedGrams = new Map<string, number>();
  let grams = bag.gramsTotal;
  for (const e of sorted) {
    if (e.type === 'brewed' && e.bagId === bag.id) {
      brewedGrams.set(e.id, e.grams);
      grams -= e.grams;
    } else if (e.type === 'unbrewed') {
      const g = brewedGrams.get(e.brewedEntryId);
      if (g !== undefined && !undone.has(e.brewedEntryId)) {
        undone.add(e.brewedEntryId);
        grams += g;
      }
    } else if (e.type === 'grams_corrected' && e.bagId === bag.id) {
      grams = e.gramsLeft;
    } else if (e.type === 'finished' && e.bagId === bag.id) {
      grams = 0;
    }
    grams = Math.max(0, grams);
  }
  return grams;
}

function fakeAgeDays(bag: Bag, today: ISODate): number | null {
  let roast: ISODate | null = bag.roastDate ?? null;
  if (!roast && bag.ageChip) {
    const days = CHIP_DAYS[bag.ageChip];
    roast = days === null ? null : addDays(today, -days);
  }
  if (!roast) return null;
  return Math.max(0, diffDays(today, roast) - bag.frozenDays);
}

export function fakePlan(input: PlanInput): PlanResult {
  const slots: PlannedSlot[] = [];
  const lockedAt = new Map(input.locked.map((a) => [`${a.date}#${a.slot}`, a]));
  const pool = input.bags.filter((b) => b.bag.storage !== 'frozen' && b.dosesLeft > 0);
  const method = input.methods[0];
  let turn = 0;
  for (const day of input.days) {
    for (let slot = 0; slot < input.settings.cupsPerDay; slot += 1) {
      const lock = lockedAt.get(`${day.date}#${slot}`);
      if (lock) {
        slots.push({
          date: day.date,
          slot,
          bagId: lock.bagId,
          methodId: lock.methodId,
          reason: lock.reason,
          locked: true,
        });
        continue;
      }
      const pick = pool[turn % Math.max(1, pool.length)];
      turn += 1;
      if (!pick || !method) continue;
      slots.push({
        date: day.date,
        slot,
        bagId: pick.bag.id,
        methodId: method.id,
        reason: FAKE_REASON,
        locked: false,
      });
    }
  }
  const warnings: PlanResult['warnings'] =
    pool.length < 2 ? [{ type: 'small_rotation', bagCount: pool.length }] : [];
  return { slots, warnings, score: slots.length };
}

export type FakeCore = CoreApi & { planCalls: PlanInput[] };

export function createFakeCore(overrides: Partial<CoreApi> = {}): FakeCore {
  const planCalls: PlanInput[] = [];
  const base: CoreApi = {
    defaultCurve: (level) => CURVES[level ?? 'medium'],
    estimateRoastDate: (chip, today) => {
      const days = CHIP_DAYS[chip];
      return days === null ? null : addDays(today, -days);
    },
    ageDays: fakeAgeDays,
    freshnessFactor: () => 1,
    dayWeight: (day) => Math.min(1, (day.busyness - 1) / 4 + (day.important ? 0.3 : 0)),
    gramsLeft: fakeGramsLeft,
    plan: fakePlan,
  };
  const merged = { ...base, ...overrides };
  return {
    ...merged,
    planCalls,
    plan: (input) => {
      planCalls.push(input);
      return merged.plan(input);
    },
  };
}
