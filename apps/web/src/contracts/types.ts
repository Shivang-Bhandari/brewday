export type Id = string;            // UUID v4 from newId()
export type ISODate = string;       // 'YYYY-MM-DD', the user's local calendar date
export type ISODateTime = string;   // full ISO 8601 with offset

export interface BaseRecord {
  id: Id;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
}

export type BagStorage = 'sealed' | 'open' | 'frozen';
export type BagStatus = 'resting' | 'in_rotation' | 'finished';
export type AgeChip = 'this_week' | 'two_weeks' | 'three_to_four_weeks' | 'older' | 'unknown';

/** Days are counted from roast date, minus days spent frozen. */
export interface FreshnessCurve {
  restDays: number;      // before this, too fresh (factor rises from 0.6 to 1)
  peakEndDay: number;    // from restDays to here, factor = 1
  fadeEndDay: number;    // from peakEndDay to here, factor falls to floor
  floor: number;         // factor after fadeEndDay, e.g. 0.3
}

export type RoastLevel = 'light' | 'medium' | 'dark';

/** India's growing regions: the Coffee Board's 13 regional coffees, plus Koraput (Kaapi passport). */
export const COFFEE_REGION_IDS = [
  'bababudangiris', 'chikmagalur', 'manjarabad', 'coorg', 'biligiris', 'wayanad', 'travancore',
  'nilgiris', 'anamalais', 'pulneys', 'sheveroys', 'araku', 'koraput', 'brahmaputra',
] as const;
export type CoffeeRegionId = (typeof COFFEE_REGION_IDS)[number];
/** 'elsewhere' = grown outside India, or a blend of regions. It never earns a stamp. */
export type BagRegion = CoffeeRegionId | 'elsewhere';

export interface Bag extends BaseRecord {
  name: string;
  roaster?: string;
  origin?: string;
  region?: BagRegion;           // where in India it was grown; missing = not said yet
  estate?: string;              // farm, estate or collective, as printed on the bag
  harvestYear?: number;         // first year of the crop season: 2025 = the 2025/26 crop
  process?: string;
  roastLevel?: RoastLevel;
  roastDate?: ISODate;          // exact, from the calendar picker
  ageChip?: AgeChip;            // used only when roastDate is missing
  sourceUrl?: string;           // optional link to the coffee's page
  gramsTotal: number;           // default 250
  doseGrams: number;            // default from settings
  rank: number;                 // 1 = favourite; unique among non-finished bags
  methodIds: Id[];              // methods this bag suits; empty = all methods
  freshness: FreshnessCurve;    // defaults from core.defaultCurve()
  storage: BagStorage;
  frozenDays: number;           // total days spent frozen so far
  status: BagStatus;
}
// gramsLeft is NOT stored. It is derived from the action log (see log.ts).

export interface BrewMethod extends BaseRecord {
  name: string;      // 'Pour-over', 'AeroPress', 'Espresso', ...
  minutes: number;   // typical hands-on time
}

export interface DayPlan extends BaseRecord {
  date: ISODate;                 // unique
  busyness: 1 | 2 | 3 | 4 | 5;   // default 3
  important: boolean;            // default false
  brewMinutes: number;           // default settings.defaultBrewMinutes
  source: 'manual' | 'default';
}

export interface Assignment extends BaseRecord {
  date: ISODate;
  slot: number;        // 0-based cup of the day
  bagId: Id;
  methodId: Id;
  locked: boolean;     // true when the user chose it; the solver never moves it
  reason: string;      // one plain sentence shown to the user
  generatedAt: ISODateTime;
}

export type SwapReason = 'prefer' | 'no_time' | 'ran_out' | 'someone_else' | 'mood';

export interface Settings extends BaseRecord {
  planDays: number;            // default 7
  cupsPerDay: number;          // default 1, max 3
  maxBagsInRotation: number;   // default 6
  noRepeatGap: number;         // slots before a bag may repeat, default 1
  varietyWeight: number;       // 0 to 1, default 0.3
  defaultBrewMinutes: number;  // default 10
  defaultDoseGrams: number;    // default 15
  defaultMethodId?: Id;
  onboardingDone: boolean;
}
