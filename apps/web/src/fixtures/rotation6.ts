import type { Bag, BrewMethod, DayPlan, FreshnessCurve, Settings } from '../contracts';
import { FIXTURE_CREATED_AT as AT, FIXTURE_TODAY, fixtureId } from './ids';

/*
 * Six bags against FIXTURE_TODAY (Mon 2026-12-14):
 *   2 resting  (ages 3 and 4, rest is 7 days)
 *   3 at peak  (ages 14 and 16, plus one frozen bag at age 7 once frozen days are removed)
 *   1 fading   (age 36, peak ends day 28)
 * Curve numbers are fixture values, not product defaults. The real defaults come from core.defaultCurve().
 * Coffee and roaster names are invented.
 */

const CURVE: FreshnessCurve = { restDays: 7, peakEndDay: 28, fadeEndDay: 45, floor: 0.3 };

export const pourOver: BrewMethod = { id: fixtureId(101), createdAt: AT, updatedAt: AT, name: 'Pour-over', minutes: 12 };
export const aeroPress: BrewMethod = { id: fixtureId(102), createdAt: AT, updatedAt: AT, name: 'AeroPress', minutes: 5 };
export const methods6: BrewMethod[] = [pourOver, aeroPress];

function bag(n: number, fields: Partial<Bag> & Pick<Bag, 'name' | 'rank'>): Bag {
  return {
    id: fixtureId(n),
    createdAt: AT,
    updatedAt: AT,
    gramsTotal: 250,
    doseGrams: 15,
    methodIds: [],
    freshness: CURVE,
    storage: 'sealed',
    frozenDays: 0,
    status: 'in_rotation',
    ...fields,
  };
}

export const bags6: Bag[] = [
  bag(1, { name: 'Monsoon Valley Honey', roaster: 'Tamarind Lane Roasters', origin: 'Chikmagalur', process: 'Honey', roastLevel: 'light', roastDate: '2026-11-28', rank: 1, storage: 'open' }),
  bag(2, { name: 'Hilltop Anaerobic Natural', roaster: 'Quiet Hour Coffee', origin: 'Coorg', process: 'Anaerobic natural', roastLevel: 'light', roastDate: '2026-12-10', rank: 2, status: 'resting' }),
  bag(3, { name: 'Shade Grove Washed', roaster: 'Tamarind Lane Roasters', origin: 'Araku', process: 'Washed', roastLevel: 'medium', roastDate: '2026-11-30', rank: 3, storage: 'open', methodIds: [fixtureId(101)] }),
  bag(4, { name: 'Pepper Vine Pulped Natural', roaster: 'Slow Kettle Roastery', origin: 'Wayanad', process: 'Pulped natural', roastLevel: 'medium', roastDate: '2026-12-02', rank: 4, storage: 'frozen', frozenDays: 5 }),
  bag(5, { name: 'Red Earth Natural', roaster: 'Quiet Hour Coffee', origin: 'Baba Budangiri', process: 'Natural', roastLevel: 'medium', roastDate: '2026-12-11', rank: 5, status: 'resting' }),
  bag(6, { name: 'Old Estate Washed', roaster: 'Slow Kettle Roastery', origin: 'Nilgiris', process: 'Washed', roastLevel: 'dark', roastDate: '2026-11-08', rank: 6, storage: 'open', methodIds: [fixtureId(102)] }),
];

export const settings6: Settings = {
  id: fixtureId(201),
  createdAt: AT,
  updatedAt: AT,
  planDays: 7,
  cupsPerDay: 1,
  maxBagsInRotation: 6,
  noRepeatGap: 1,
  varietyWeight: 0.3,
  defaultBrewMinutes: 10,
  defaultDoseGrams: 15,
  defaultMethodId: pourOver.id,
  onboardingDone: true,
};

const WEEK = ['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20'] as const;

/** Seven days from FIXTURE_TODAY. Thursday 2026-12-17 is busyness 5 and important. */
export const dayPlans6: DayPlan[] = WEEK.map((date, i) => {
  const thursday = date === '2026-12-17';
  return {
    id: fixtureId(301 + i),
    createdAt: AT,
    updatedAt: AT,
    date,
    busyness: thursday ? 5 : 3,
    important: thursday,
    brewMinutes: thursday ? 12 : 10,
    source: thursday ? 'manual' : 'default',
  };
});

export const rotation6 = {
  today: FIXTURE_TODAY,
  bags: bags6,
  methods: methods6,
  settings: settings6,
  dayPlans: dayPlans6,
} as const;
