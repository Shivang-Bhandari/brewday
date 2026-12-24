/*
 * Sample coffees for the passport, so it can be seen filled in before the first real stamp
 * (owner, 2026-12-24: "Publish passport with dummy data for now"). They exist only here,
 * in memory: nothing writes them to the database, so they never reach the stock, the brew
 * log, the plan or an export.
 *
 * To take them out: set SAMPLES_ON to false, or delete this file and its uses.
 */
import { brewedCups, recentHarvestYears } from '../../core';
import {
  addDays,
  type Bag,
  type BagRegion,
  type DayPlan,
  type ISODate,
  type LogEntry,
} from '../../contracts';
import type { PassportData } from './hooks/usePassport';

export const SAMPLES_ON = true;

interface Sample {
  id: string;
  name: string;
  region: BagRegion;
  estate?: string;
  /** Crop seasons back from the current one. */
  cropsAgo?: number;
  /** How many days ago each cup was brewed. */
  brewed: number[];
}

const SAMPLES: readonly Sample[] = [
  {
    id: 'sample-1',
    name: 'Riverdale Natural',
    region: 'sheveroys',
    estate: 'Riverdale',
    cropsAgo: 2,
    brewed: [14, 3],
  },
  {
    id: 'sample-2',
    name: 'Attikan Estate',
    region: 'biligiris',
    estate: 'Attikan',
    cropsAgo: 1,
    brewed: [12, 6, 5],
  },
  {
    id: 'sample-3',
    name: 'Ratnagiri Washed',
    region: 'bababudangiris',
    estate: 'Ratnagiri',
    cropsAgo: 1,
    brewed: [11, 9],
  },
  { id: 'sample-4', name: 'Araku Honey', region: 'araku', brewed: [8, 2] },
  {
    id: 'sample-5',
    name: 'Kerehaklu Naturals',
    region: 'chikmagalur',
    estate: 'Kerehaklu',
    cropsAgo: 1,
    brewed: [4],
  },
  {
    id: 'sample-6',
    name: 'Mooleh Manay',
    region: 'coorg',
    estate: 'Mooleh Manay',
    cropsAgo: 1,
    brewed: [],
  },
];

/** Days ago, busyness, important. */
const SAMPLE_DAYS: readonly [number, DayPlan['busyness'], boolean][] = [
  [12, 5, true],
  [9, 4, false],
  [5, 5, false],
];

/** The samples as the passport reads real data, dated back from `today`. */
export function samplePassport(today: ISODate): PassportData {
  const record = (id: string) => ({ id, createdAt: today, updatedAt: today });
  const crops = recentHarvestYears(today);
  const bags = SAMPLES.map((s, i): Bag => {
    const harvestYear = s.cropsAgo === undefined ? undefined : crops[s.cropsAgo];
    return {
      ...record(s.id),
      name: s.name,
      region: s.region,
      ...(s.estate !== undefined && { estate: s.estate }),
      ...(harvestYear !== undefined && { harvestYear }),
      gramsTotal: 250,
      doseGrams: 15,
      rank: i + 1,
      methodIds: [],
      freshness: { restDays: 0, peakEndDay: 0, fadeEndDay: 0, floor: 0 },
      storage: 'open',
      frozenDays: 0,
      status: 'in_rotation',
    };
  });
  const log = SAMPLES.flatMap((s) =>
    s.brewed.map((ago): LogEntry => {
      const date = addDays(today, -ago);
      return {
        ...record(`${s.id}-${ago}`),
        at: date,
        type: 'brewed',
        bagId: s.id,
        date,
        slot: 0,
        grams: 15,
      };
    }),
  );
  const days = SAMPLE_DAYS.map(([ago, busyness, important]): DayPlan => {
    const date = addDays(today, -ago);
    return { ...record(date), date, busyness, important, brewMinutes: 10, source: 'manual' };
  });
  return { bags, cups: brewedCups(log, days) };
}
