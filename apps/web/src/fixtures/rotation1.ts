import type { Bag, DayPlan, Settings } from '../contracts';
import { FIXTURE_CREATED_AT as AT, FIXTURE_TODAY, fixtureId } from './ids';
import { dayPlans6, methods6, settings6 } from './rotation6';

/** A single bag, for the small_rotation path. */
export const onlyBag: Bag = {
  id: fixtureId(11),
  createdAt: AT,
  updatedAt: AT,
  name: 'Lone Peak Washed',
  roaster: 'Quiet Hour Coffee',
  roastLevel: 'medium',
  roastDate: '2026-11-30',
  gramsTotal: 250,
  doseGrams: 15,
  rank: 1,
  methodIds: [],
  freshness: { restDays: 7, peakEndDay: 28, fadeEndDay: 45, floor: 0.3 },
  storage: 'open',
  frozenDays: 0,
  status: 'in_rotation',
};

const settings1: Settings = { ...settings6, id: fixtureId(202) };
const dayPlans1: DayPlan[] = dayPlans6.map((d, i) => ({ ...d, id: fixtureId(401 + i) }));

export const rotation1 = {
  today: FIXTURE_TODAY,
  bags: [onlyBag],
  methods: methods6,
  settings: settings1,
  dayPlans: dayPlans1,
} as const;
