/**
 * The Kaapi passport: which regions the person has brewed, read from the action log.
 * A stamp comes from brewing a cup, not from adding a bag; undoing the brew takes it back.
 */
import type { Bag, CoffeeRegionId, DayPlan, Id, ISODate, LogEntry } from '../../contracts';
import { dayWeight } from '../days';
import { HEAVY_DAY_WEIGHT } from '../plan/reasons';
import { placeForBag, type PlaceGuess } from './match';

/** One brewed cup with the day it was for. */
export interface Cup {
  /** The brew's log entry. */
  id: Id;
  bagId: Id;
  date: ISODate;
  slot: number;
  weight: number;
  /** At or above HEAVY_DAY_WEIGHT, the same line the planner uses for its best-bag rule. */
  hard: boolean;
  busyness: DayPlan['busyness'];
  important: boolean;
}

export interface RegionStamp {
  region: CoffeeRegionId;
  cups: number;
  hardCups: number;
  firstDate: ISODate;
  /** Distinct crop years brewed, oldest first. Empty when no bag says. */
  harvestYears: number[];
  /** Distinct estate names, in the order first brewed. */
  estates: string[];
}

/** Bags with no region yet: `guess` is what the bag's own words suggest, if anything. */
export interface UnplacedBag {
  bag: Bag;
  guess?: PlaceGuess;
}

/** Every brew that was not undone, oldest day first. `days` may cover more than the brews. */
export function brewedCups(log: readonly LogEntry[], days: readonly DayPlan[]): Cup[] {
  const undone = new Set(log.flatMap((e) => (e.type === 'unbrewed' ? [e.brewedEntryId] : [])));
  const byDate = new Map(days.map((d) => [d.date, d]));
  return log
    .flatMap((e): Cup[] => {
      if (e.type !== 'brewed' || undone.has(e.id)) return [];
      const day = byDate.get(e.date);
      const weight = day ? dayWeight(day) : 0;
      return [
        {
          id: e.id,
          bagId: e.bagId,
          date: e.date,
          slot: e.slot,
          weight,
          hard: weight >= HEAVY_DAY_WEIGHT,
          busyness: day?.busyness ?? 3,
          important: day?.important ?? false,
        },
      ];
    })
    .sort((a, b) => compare(a.date, b.date) || a.slot - b.slot || compare(a.id, b.id));
}

function compare(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** One stamp for each region with at least one of `cups`, in the order they were earned. */
export function regionStamps(bags: readonly Bag[], cups: readonly Cup[]): RegionStamp[] {
  const byId = new Map(bags.map((b) => [b.id, b]));
  const stamps = new Map<CoffeeRegionId, RegionStamp>();
  for (const cup of cups) {
    const bag = byId.get(cup.bagId);
    if (!bag?.region || bag.region === 'elsewhere') continue;
    let stamp = stamps.get(bag.region);
    if (!stamp) {
      stamp = {
        region: bag.region,
        cups: 0,
        hardCups: 0,
        firstDate: cup.date,
        harvestYears: [],
        estates: [],
      };
      stamps.set(bag.region, stamp);
    }
    stamp.cups += 1;
    if (cup.hard) stamp.hardCups += 1;
    if (bag.harvestYear !== undefined && !stamp.harvestYears.includes(bag.harvestYear)) {
      stamp.harvestYears.push(bag.harvestYear);
      stamp.harvestYears.sort((a, b) => a - b);
    }
    const estate = bag.estate?.trim();
    if (estate && !stamp.estates.some((e) => e.toLowerCase() === estate.toLowerCase())) {
      stamp.estates.push(estate);
    }
  }
  return [...stamps.values()];
}

/**
 * Hard-day cups, hardest day first. The weight stops at 1, so among the very heaviest days
 * an important one comes first; then the latest.
 */
export function hardestCups(cups: readonly Cup[]): Cup[] {
  return cups
    .filter((c) => c.hard)
    .sort(
      (a, b) =>
        b.weight - a.weight ||
        Number(b.important) - Number(a.important) ||
        compare(b.date, a.date) ||
        a.slot - b.slot,
    );
}

export function unplacedBags(bags: readonly Bag[]): UnplacedBag[] {
  return bags
    .filter((b) => b.region === undefined)
    .map((bag) => {
      const guess = placeForBag(bag);
      return guess ? { bag, guess } : { bag };
    });
}

/**
 * Crop seasons to offer for a coffee bought around `today`: the current one and the two
 * before it. The season runs October to September, so in December 2026 it is 2026/27.
 */
export function recentHarvestYears(today: ISODate): number[] {
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7));
  const current = month >= 10 ? year : year - 1;
  return [current, current - 1, current - 2];
}

/** 2025 as "2025/26". */
export function harvestText(harvestYear: number): string {
  return `${harvestYear}/${String((harvestYear + 1) % 100).padStart(2, '0')}`;
}
