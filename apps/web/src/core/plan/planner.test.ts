import { describe, expect, it } from 'vitest';

import { addDays } from '../../contracts';
import type {
  Assignment,
  Bag,
  BagState,
  BrewMethod,
  DayPlan,
  ISODate,
  LogEntry,
  PlanInput,
  PlanResult,
  Settings,
} from '../../contracts';
import { FIXTURE_TODAY, bags6, logSample, rotation1, rotation6 } from '../../fixtures';
import { ageDays } from '../freshness';
import { bagState } from '../stock';
import { plan } from '.';
import { MAX_MOVES, improve } from './improve';
import { phaseAt, reasonFor, reasonKind, reasonText, weekdayName } from './reasons';
import {
  AVOIDABLE_REPEAT_PENALTY,
  EMPTY,
  avoidableRepeats,
  buildContext,
  chooseMethod,
  lockedOnly,
  scoreAssignment,
  scoreParts,
  scoreSlots,
  staleDoses,
  varietyPenalty,
} from './score';
import { breaksGap, compareTies, seed, urgency } from './seed';

const T = '2026-12-01T07:00:00+05:30';
const TODAY = FIXTURE_TODAY; // Monday 2026-12-14

function fromFixture(
  r: typeof rotation6 | typeof rotation1,
  log: readonly LogEntry[] = [],
  patch: Partial<PlanInput> = {},
): PlanInput {
  return {
    today: TODAY,
    days: [...r.dayPlans],
    bags: r.bags.map((b) => bagState(b, log, TODAY)),
    methods: [...r.methods],
    locked: [],
    settings: r.settings,
    ...patch,
  };
}

const r6 = () => fromFixture(rotation6, logSample);
const nameOf = (id: string) => bags6.find((b) => b.id === id)?.name;

function makeBag(n: number, fields: Partial<Bag> = {}): Bag {
  return {
    id: `bag-${String(n).padStart(2, '0')}`,
    createdAt: T,
    updatedAt: T,
    name: `Bag ${n}`,
    gramsTotal: 250,
    doseGrams: 15,
    rank: n,
    methodIds: [],
    freshness: { restDays: 7, peakEndDay: 28, fadeEndDay: 45, floor: 0.3 },
    storage: 'open',
    frozenDays: 0,
    status: 'in_rotation',
    roastDate: addDays(TODAY, -14),
    origin: `Origin ${n}`,
    process: `Process ${n}`,
    ...fields,
  };
}

function state(bag: Bag, doses: number): BagState {
  return { bag, gramsLeft: doses * bag.doseGrams, dosesLeft: doses, ageDays: ageDays(bag, TODAY) };
}

function makeDays(count: number, fields: (i: number) => Partial<DayPlan> = () => ({})): DayPlan[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `day-${i}`,
    createdAt: T,
    updatedAt: T,
    date: addDays(TODAY, i),
    busyness: 3,
    important: false,
    brewMinutes: 10,
    source: 'default',
    ...fields(i),
  }));
}

const METHODS: BrewMethod[] = [
  { id: 'm-pour', createdAt: T, updatedAt: T, name: 'Pour-over', minutes: 12 },
  { id: 'm-aero', createdAt: T, updatedAt: T, name: 'AeroPress', minutes: 5 },
];

function makeSettings(fields: Partial<Settings> = {}): Settings {
  return {
    id: 'settings',
    createdAt: T,
    updatedAt: T,
    planDays: 7,
    cupsPerDay: 1,
    maxBagsInRotation: 6,
    noRepeatGap: 1,
    varietyWeight: 0.3,
    defaultBrewMinutes: 10,
    defaultDoseGrams: 15,
    onboardingDone: true,
    ...fields,
  };
}

function synthetic(
  bags: BagState[],
  opts: {
    days?: DayPlan[];
    settings?: Partial<Settings>;
    locked?: Assignment[];
    methods?: BrewMethod[];
  } = {},
): PlanInput {
  const settings = makeSettings(opts.settings);
  return {
    today: TODAY,
    days: opts.days ?? makeDays(settings.planDays),
    bags,
    methods: opts.methods ?? METHODS,
    locked: opts.locked ?? [],
    settings,
  };
}

function lock(date: ISODate, slot: number, bagId: string, methodId: string): Assignment {
  return {
    id: `lock-${date}-${slot}`,
    createdAt: T,
    updatedAt: T,
    date,
    slot,
    bagId,
    methodId,
    locked: true,
    reason: '',
    generatedAt: T,
  };
}

/** Checks every hard constraint of brief 2.5 and returns the slot counts per bag. */
function expectValid(input: PlanInput, result: PlanResult): Map<string, number> {
  const counts = new Map<string, number>();
  const byId = new Map(input.bags.map((s) => [s.bag.id, s]));
  const days = new Map(input.days.map((d) => [d.date, d]));
  const methods = new Map(input.methods.map((m) => [m.id, m]));
  const keys = new Set<string>();
  for (const s of result.slots) {
    const key = `${s.date}#${s.slot}`;
    expect(keys.has(key), `duplicate slot ${key}`).toBe(false);
    keys.add(key);
    counts.set(s.bagId, (counts.get(s.bagId) ?? 0) + 1);
    expect(s.reason.length).toBeGreaterThan(0);
    if (s.locked) continue;
    const st = byId.get(s.bagId);
    const day = days.get(s.date);
    const m = methods.get(s.methodId);
    expect(st && day && m).toBeTruthy();
    if (!st || !day || !m) continue;
    expect(st.bag.status).not.toBe('finished');
    expect(st.bag.storage).not.toBe('frozen');
    expect(m.minutes).toBeLessThanOrEqual(day.brewMinutes);
    if (st.bag.methodIds.length > 0) expect(st.bag.methodIds).toContain(m.id);
  }
  for (const [id, n] of counts) {
    const st = byId.get(id);
    if (st) expect(n).toBeLessThanOrEqual(st.dosesLeft);
  }
  // Slots come in date order, then cup order.
  const order = result.slots.map((s) => `${s.date}#${s.slot}`);
  expect(order).toEqual([...order].sort());
  return counts;
}

describe('plan on rotation6 (with the two-week log)', () => {
  const input = r6();
  const result = plan(input);

  it('is valid and fills all seven days', () => {
    expectValid(input, result);
    expect(result.slots.map((s) => s.date)).toEqual(input.days.map((d) => d.date));
  });

  it('never plans the frozen bag', () => {
    const frozen = bags6.find((b) => b.storage === 'frozen');
    expect(result.slots.some((s) => s.bagId === frozen?.id)).toBe(false);
  });

  it('uses the default method where it fits, and the slowest fitting one otherwise', () => {
    const thursday = result.slots.find((s) => s.date === '2026-12-17');
    expect(thursday?.methodId).toBe(rotation6.methods[0]?.id); // Pour-over, 12 min fits 12
    const monday = result.slots.find((s) => s.date === TODAY);
    expect(monday?.methodId).toBe(rotation6.methods[1]?.id); // only AeroPress fits 10 min
  });

  it('warns that the fading bag will go stale, and nothing else', () => {
    expect(result.warnings).toEqual([
      { type: 'will_go_stale', bagId: bags6[5]?.id, dosesWasted: 9 },
    ]);
  });

  it('reports the score of its slots', () => {
    expect(result.score).toBeCloseTo(scoreSlots(input, result.slots), 12);
  });

  it('seeds the bag with too many doses for its window first', () => {
    // Old Estate Washed is past its peak with 13 doses left: urgency 13 per day.
    const ctx = buildContext(input);
    const s = seed(ctx);
    const oldEstate = ctx.bags.findIndex((b) => b.id === bags6[5]?.id);
    expect(urgency(ctx.bags[oldEstate]!, 13)).toBe(13);
    expect(s.assign[0]).toBe(oldEstate);
    expect(s.urgentSlots.has(0)).toBe(true);
    // It is the only urgent bag: the others have fewer doses than days left in their peak.
    for (const i of s.urgentSlots) expect(s.assign[i]).toBe(oldEstate);
  });

  it('gives Thursday the highest-value bag that fits its brew time in the seed', () => {
    // Seed step 2 fills the heaviest day first with the highest-Q bag that fits. On rotation6 the
    // urgent Old Estate Washed takes every slot in step 1, so check step 2 without it.
    const noUrgent = { ...input, bags: input.bags.filter((s) => s.bag.id !== bags6[5]?.id) };
    const ctx = buildContext(noUrgent);
    const s = seed(ctx);
    const thursday = ctx.slots.findIndex((sl) => sl.date === '2026-12-17');
    expect(ctx.bags[s.assign[thursday]!]?.name).toBe('Monsoon Valley Honey');
  });

  it('gives Thursday the top bag even though the objective alone would not (owner rule)', () => {
    // Owner decision 2026-12-12, "Always the best bag": a heavy day's first cup is pinned to the
    // highest-Q bag that fits. The objective alone preferred Hilltop (Q 0.9) on Thursday and four
    // Monsoon cups elsewhere, so the pinned plan may score a little lower; that is the price.
    const thursday = result.slots.find((s) => s.date === '2026-12-17');
    expect(nameOf(thursday?.bagId ?? '')).toBe('Monsoon Valley Honey');
    expect(thursday?.reason).toBe(
      "Thursday looks heavy, so it gets your favourite that's at its best.",
    );
  });

  it('beats the plain rule "brew the bag closest to the end of its window" (phase 0 question)', () => {
    const ctx = buildContext(input);
    const counts = new Map<string, number>();
    const baseline: { date: ISODate; slot: number; bagId: string }[] = [];
    for (const sl of ctx.slots) {
      const pick = ctx.bags
        .filter(
          (b) =>
            b.assignable &&
            b.methodByDay[sl.dayIndex] !== null &&
            (counts.get(b.id) ?? 0) < b.doses &&
            b.lastUsefulDate !== null,
        )
        .sort((a, b) =>
          a.lastUsefulDate! < b.lastUsefulDate!
            ? -1
            : a.lastUsefulDate! > b.lastUsefulDate!
              ? 1
              : 0,
        )[0];
      if (!pick) continue;
      counts.set(pick.id, (counts.get(pick.id) ?? 0) + 1);
      baseline.push({ date: sl.date, slot: sl.slot, bagId: pick.id });
    }
    expect(baseline).toHaveLength(7);
    const baselineScore = scoreSlots(input, baseline);
    expect(result.score).toBeGreaterThanOrEqual(baselineScore);
  });
});

describe('plan on rotation1', () => {
  const input = fromFixture(rotation1);
  const result = plan(input);

  it('is valid, uses the one bag every day and warns about the small rotation', () => {
    expectValid(input, result);
    expect(result.slots).toHaveLength(7);
    expect(result.warnings).toEqual([{ type: 'small_rotation', bagCount: 1 }]);
  });

  it('seeds the urgent bag first and says so', () => {
    // 16 doses and 14 days left in its peak. Heavy Thursday's pinned cup uses one dose, so one
    // early cup makes up the difference.
    expect(result.slots[0]?.reason).toBe('At its best now, with 16 cups left to use.');
    expect(result.slots[1]?.reason).not.toBe(result.slots[0]?.reason);
  });

  it('gives Thursday the heavy-day reason', () => {
    const thursday = result.slots.find((s) => s.date === '2026-12-17');
    expect(thursday?.reason).toBe(
      "Thursday looks heavy, so it gets your favourite that's at its best.",
    );
  });
});

describe('heavy days', () => {
  it('get the highest-value bag that fits their brew time', () => {
    // Three bags with one dose each over three days: the best bag must go to the heavy Tuesday.
    const bags = [1, 2, 3].map((n) => state(makeBag(n), 1));
    const days = makeDays(3, (i) => (i === 1 ? { busyness: 5, important: true } : {}));
    const result = plan(synthetic(bags, { days, settings: { planDays: 3 } }));
    const tuesday = result.slots.find((s) => s.date === addDays(TODAY, 1));
    expect(tuesday?.bagId).toBe('bag-01');
    expect(tuesday?.reason).toBe(
      "Tuesday looks heavy, so it gets your favourite that's at its best.",
    );
  });

  it('skip a bag whose methods do not fit the day', () => {
    // The favourite only takes Pour-over (12 min); the heavy day allows 5 minutes.
    const fav = state(makeBag(1, { methodIds: ['m-pour'] }), 1);
    const other = state(makeBag(2), 2);
    const days = makeDays(2, (i) =>
      i === 0 ? { busyness: 5, brewMinutes: 5 } : { busyness: 1, brewMinutes: 15 },
    );
    const result = plan(synthetic([fav, other], { days, settings: { planDays: 2 } }));
    expect(result.slots[0]).toMatchObject({ bagId: 'bag-02', methodId: 'm-aero' });
    expect(result.slots[1]).toMatchObject({ bagId: 'bag-01', methodId: 'm-pour' });
    expectValid(synthetic([fav, other], { days, settings: { planDays: 2 } }), result);
  });
});

describe('hard constraints', () => {
  it('never gives a bag more slots than its doses, and warns when slots run out', () => {
    const input = synthetic([state(makeBag(1), 2), state(makeBag(2), 1)]);
    const result = plan(input);
    const counts = expectValid(input, result);
    expect(counts.get('bag-01')).toBe(2);
    expect(counts.get('bag-02')).toBe(1);
    expect(result.slots).toHaveLength(3);
    const runsOut = result.warnings.filter((w) => w.type === 'runs_out');
    expect(runsOut).toHaveLength(4);
    expect(runsOut.map((w) => ('date' in w ? w.date : ''))).toEqual(
      [...runsOut.map((w) => ('date' in w ? w.date : ''))].sort(),
    );
  });

  it('warns no_time when bags have doses but no method fits', () => {
    const input = synthetic([state(makeBag(1), 10), state(makeBag(2), 10)], {
      days: makeDays(7, (i) => (i === 2 ? { brewMinutes: 3 } : {})),
      settings: { cupsPerDay: 2 },
    });
    const result = plan(input);
    expectValid(input, result);
    expect(result.warnings).toEqual([
      { type: 'no_time', date: addDays(TODAY, 2), slot: 0 },
      { type: 'no_time', date: addDays(TODAY, 2), slot: 1 },
    ]);
  });

  it('warns runs_out once per date and orders gaps by date and slot', () => {
    const input = synthetic([state(makeBag(1), 1), state(makeBag(2), 1)], {
      days: makeDays(3, (i) => (i === 0 ? { brewMinutes: 3 } : {})),
      settings: { planDays: 3, cupsPerDay: 2 },
    });
    const result = plan(input);
    expect(result.warnings).toEqual([
      { type: 'no_time', date: TODAY, slot: 0 },
      { type: 'no_time', date: TODAY, slot: 1 },
      { type: 'runs_out', date: addDays(TODAY, 2) },
    ]);
  });

  it('never plans finished or frozen bags, and treats an empty rotation as running out', () => {
    const finished = state(makeBag(1, { status: 'finished' }), 10);
    const frozen = state(makeBag(2, { storage: 'frozen' }), 10);
    const input = synthetic([finished, frozen], { settings: { planDays: 2 } });
    const result = plan(input);
    expect(result.slots).toEqual([]);
    expect(result.warnings).toEqual([
      { type: 'runs_out', date: TODAY },
      { type: 'runs_out', date: addDays(TODAY, 1) },
      { type: 'small_rotation', bagCount: 0 },
    ]);
    expect(plan(synthetic([], { settings: { planDays: 1 } })).warnings).toEqual([
      { type: 'runs_out', date: TODAY },
      { type: 'small_rotation', bagCount: 0 },
    ]);
  });

  it('keeps locked slots, counts their doses and gives them the locked reason', () => {
    const a = state(makeBag(1), 2);
    const b = state(makeBag(2), 5);
    const locked = [
      lock(addDays(TODAY, 3), 0, 'bag-01', 'm-pour'),
      lock(addDays(TODAY, 5), 0, 'bag-01', 'm-aero'),
    ];
    const input = synthetic([a, b], { locked });
    const result = plan(input);
    const counts = expectValid(input, result);
    expect(counts.get('bag-01')).toBe(2); // both doses are taken by the locks
    for (const l of locked) {
      expect(result.slots).toContainEqual({
        date: l.date,
        slot: 0,
        bagId: 'bag-01',
        methodId: l.methodId,
        locked: true,
        reason: 'You picked this one.',
      });
    }
    expect(result.slots.filter((s) => !s.locked).every((s) => s.bagId === 'bag-02')).toBe(true);
  });

  it('keeps a locked slot whose bag is not in the input, and ignores locks outside the window', () => {
    const input = synthetic([state(makeBag(1), 10)], {
      settings: { planDays: 2 },
      locked: [
        lock(TODAY, 0, 'gone-bag', 'm-aero'),
        lock(addDays(TODAY, -1), 0, 'bag-01', 'm-aero'),
        lock(addDays(TODAY, 1), 3, 'bag-01', 'm-aero'),
        { ...lock(TODAY, 0, 'bag-01', 'm-aero'), id: 'zzz' }, // a second lock on the same slot loses
      ],
    });
    const result = plan(input);
    expect(result.slots).toEqual([
      {
        date: TODAY,
        slot: 0,
        bagId: 'gone-bag',
        methodId: 'm-aero',
        locked: true,
        reason: 'You picked this one.',
      },
      expect.objectContaining({ date: addDays(TODAY, 1), slot: 0, bagId: 'bag-01', locked: false }),
    ]);
  });
});

describe('determinism', () => {
  it('gives deeply equal output for the same input, and ignores the order of bags and days', () => {
    const input = r6();
    const a = plan(input);
    expect(plan(input)).toEqual(a);
    const shuffled = { ...input, bags: [...input.bags].reverse(), days: [...input.days].reverse() };
    expect(plan(shuffled)).toEqual(a);
  });
});

describe('coffees that are still resting', () => {
  const resting = (n: number, days = 14) =>
    makeBag(n, {
      roastDate: TODAY,
      freshness: { restDays: days, peakEndDay: 28, fadeEndDay: 45, floor: 0.3 },
    });
  const names = (input: PlanInput) => {
    const byId = new Map(input.bags.map((s) => [s.bag.id, s.bag.name]));
    return plan(input).slots.map((s) => byId.get(s.bagId));
  };

  it('are not planned while a rested coffee fits, even a lower-ranked one', () => {
    const input = synthetic([state(resting(1), 16), state(makeBag(2), 16), state(makeBag(3), 16)]);
    const got = names(input);
    expect(got).toHaveLength(7);
    expect(got).not.toContain('Bag 1');
  });

  it('come in on the day their rest ends', () => {
    const input = synthetic([
      state(resting(1, 3), 16),
      state(makeBag(2), 16),
      state(makeBag(3), 16),
    ]);
    const got = names(input);
    expect(got.slice(0, 3)).not.toContain('Bag 1');
    expect(got.slice(3)).toContain('Bag 1');
  });

  it('do not take early cups for being plentiful', () => {
    // 60 doses make the resting bag urgent; it still waits.
    const input = synthetic([state(resting(1), 60), state(makeBag(2), 16)]);
    expect(names(input)).not.toContain('Bag 1');
  });

  it('are used, with a true reason, when nothing else is ready', () => {
    const input = synthetic([state(resting(1), 16)]);
    const { slots } = plan(input);
    expect(slots).toHaveLength(7);
    for (const s of slots) {
      expect(s.reason).toBe('Still resting, but nothing else is ready for this cup.');
    }
  });

  it('still take a heavy day when they are the best coffee (owner rule), and say so', () => {
    const input = synthetic([state(resting(1), 16), state(makeBag(2), 16), state(makeBag(3), 16)], {
      days: makeDays(7, (i) => (i === 6 ? { busyness: 5, important: true } : {})),
    });
    const { slots } = plan(input);
    const heavy = slots[6];
    const best = input.bags.find((s) => s.bag.id === heavy?.bagId)?.bag.name;
    // Six days into a 14-day rest the favourite scores 0.77; the rested runner-up 0.75.
    expect(best).toBe('Bag 1');
    expect(heavy?.reason).toContain('though it is still resting');
    expect(names(input).slice(0, 6)).not.toContain('Bag 1');
  });
});

describe('cups before a coffee repeats', () => {
  const names = (input: PlanInput) => {
    const byId = new Map(input.bags.map((s) => [s.bag.id, s.bag.name]));
    return plan(input).slots.map((s) => byId.get(s.bagId));
  };

  it('does not repeat the favourite back to back when another rested coffee is there', () => {
    // Found on the live app (23 Dec 2026): three bags gave the favourite five days of seven, three
    // of them in a row, with "Cups before a coffee repeats" set to 1.
    const input = synthetic([1, 2, 3].map((n) => state(makeBag(n), 16)));
    const got = names(input);
    expect(got).toHaveLength(7);
    for (let i = 1; i < got.length; i += 1) expect(got[i]).not.toBe(got[i - 1]);
  });

  it('keeps a longer gap when there are enough coffees', () => {
    const input = synthetic(
      [1, 2, 3, 4].map((n) => state(makeBag(n), 16)),
      { settings: { noRepeatGap: 2 } },
    );
    const got = names(input);
    for (let i = 2; i < got.length; i += 1) {
      expect(got[i]).not.toBe(got[i - 1]);
      expect(got[i]).not.toBe(got[i - 2]);
    }
  });

  it('repeats rather than pour a coffee that is still resting or long faded', () => {
    const input = synthetic([
      state(makeBag(1), 16),
      state(
        makeBag(2, {
          roastDate: addDays(TODAY, 0),
          freshness: { restDays: 20, peakEndDay: 28, fadeEndDay: 45, floor: 0.3 },
        }),
        16,
      ),
      state(makeBag(3, { roastDate: addDays(TODAY, -60) }), 1),
    ]);
    const ctx = buildContext(input);
    expect(
      avoidableRepeats(
        ctx,
        ctx.slots.map(() => 0),
      ),
    ).toBe(0);
    expect(names(input).filter((n) => n === 'Bag 1').length).toBeGreaterThan(4);
  });

  it('still gives a heavy day its best bag, and keeps the days beside it different', () => {
    const input = synthetic(
      [1, 2, 3].map((n) => state(makeBag(n), 16)),
      {
        days: makeDays(7, (i) => (i === 3 ? { busyness: 5, important: true } : {})),
      },
    );
    const got = names(input);
    expect(got[3]).toBe('Bag 1');
    expect(got[2]).not.toBe('Bag 1');
    expect(got[4]).not.toBe('Bag 1');
  });

  it('lets two heavy days in a row share the best bag', () => {
    const input = synthetic(
      [1, 2, 3].map((n) => state(makeBag(n), 16)),
      {
        days: makeDays(7, (i) => (i === 3 || i === 4 ? { busyness: 5, important: true } : {})),
      },
    );
    expect(names(input).slice(3, 5)).toEqual(['Bag 1', 'Bag 1']);
  });

  it('allows repeats when the setting is 0', () => {
    const ctx = buildContext(
      synthetic(
        [1, 2].map((n) => state(makeBag(n), 16)),
        { settings: { noRepeatGap: 0 } },
      ),
    );
    expect(
      avoidableRepeats(
        ctx,
        ctx.slots.map(() => 0),
      ),
    ).toBe(0);
  });
});

describe('several cups a day', () => {
  it('fills every cup and keeps slots in date then cup order', () => {
    const bags = [1, 2, 3, 4].map((n) => state(makeBag(n), 8));
    const input = synthetic(bags, { settings: { cupsPerDay: 3, planDays: 7 } });
    const result = plan(input);
    expectValid(input, result);
    expect(result.slots).toHaveLength(21);
    expect(result.slots.slice(0, 3).map((s) => s.slot)).toEqual([0, 1, 2]);
  });
});

describe('chooseMethod', () => {
  const day = makeDays(1, () => ({ brewMinutes: 12 }))[0]!;
  const bag = makeBag(1);
  const third: BrewMethod = { id: 'm-v60', createdAt: T, updatedAt: T, name: 'A V60', minutes: 12 };

  it('takes the default method when it fits', () => {
    expect(chooseMethod(bag, day, METHODS, 'm-aero')).toBe('m-aero');
  });

  it('takes the slowest fitting method otherwise, ties by name', () => {
    expect(chooseMethod(bag, day, [...METHODS, third], undefined)).toBe('m-v60');
    expect(chooseMethod(bag, day, [...METHODS, third], 'unknown')).toBe('m-v60');
    const twin: BrewMethod = { ...third, id: 'm-aaa' };
    expect(chooseMethod(bag, day, [third, twin], undefined)).toBe('m-aaa');
  });

  it('respects the bag’s methods and the day’s minutes', () => {
    expect(chooseMethod(makeBag(1, { methodIds: ['m-aero'] }), day, METHODS, 'm-pour')).toBe(
      'm-aero',
    );
    const short = { ...day, brewMinutes: 4 };
    expect(chooseMethod(bag, short, METHODS, undefined)).toBeNull();
  });
});

describe('score', () => {
  it('counts repeats within noRepeatGap and neighbours sharing origin or process', () => {
    const a = state(makeBag(1, { origin: 'Coorg' }), 10);
    const b = state(makeBag(2, { origin: ' coorg ', process: 'Washed' }), 10);
    const c = state(makeBag(3, { origin: '', process: 'washed' }), 10);
    const ctx = buildContext(synthetic([a, b, c], { settings: { planDays: 5, noRepeatGap: 2 } }));
    // a b a c a: repeats a..a at distance 2 (twice); neighbours a-b and b-a share an origin
    // (case and spaces ignored). So 2 x 1.0 + 2 x 0.25.
    expect(varietyPenalty(ctx, [0, 1, 0, 2, 0])).toBe(2.5);
    // b c share a process; an empty origin never matches.
    expect(varietyPenalty(ctx, [1, 2, EMPTY, EMPTY, EMPTY])).toBe(0.25);
    expect(varietyPenalty(ctx, [0, EMPTY, 0, EMPTY, 2])).toBe(1);
  });

  it('counts stale doses inside the window, by projection after it, and never for frozen bags', () => {
    // Bag 1: age 40, fades out at 45, so its last useful day is in the window (day 5).
    const inside = state(makeBag(1, { roastDate: addDays(TODAY, -40) }), 4);
    // Bag 2: age 14, last useful day 31 days out; 7-day window ends on day 6.
    const after = state(makeBag(2), 30);
    // Bag 3: already past fadeEndDay.
    const past = state(makeBag(3, { roastDate: addDays(TODAY, -60) }), 3);
    const frozen = state(makeBag(4, { storage: 'frozen', roastDate: addDays(TODAY, -60) }), 3);
    const unknown = state(makeBag(5, { roastDate: undefined }), 3);
    const ctx = buildContext(synthetic([inside, after, past, frozen, unknown]));
    const assign = [0, 0, 1, EMPTY, EMPTY, 0, 0];
    expect(staleDoses(ctx, assign, 0)).toBe(1); // 4 doses, 3 used on or before day 5
    expect(staleDoses(ctx, assign, 1)).toBe(4); // 29 left after the plan, 25 days x 1 cup after it
    expect(staleDoses(ctx, lockedOnly(ctx), 1)).toBe(5);
    expect(staleDoses(ctx, assign, 2)).toBe(3);
    expect(staleDoses(ctx, assign, 3)).toBe(0);
    expect(staleDoses(ctx, assign, 4)).toBe(0);
    expect(staleDoses(ctx, assign, 99)).toBe(0);
  });

  it('is value minus 0.5 per stale dose, varietyWeight x variety and 3 per avoidable repeat', () => {
    const ctx = buildContext(r6());
    const assign = seed(ctx).assign;
    const p = scoreParts(ctx, assign);
    expect(p.total).toBeCloseTo(
      p.value - 0.5 * p.stale - 0.3 * p.variety - AVOIDABLE_REPEAT_PENALTY * p.repeats,
      12,
    );
    expect(scoreAssignment(ctx, assign)).toBe(p.total);
  });

  it('uses (1 + dayWeight) x prefer x freshness for a slot', () => {
    const ctx = buildContext(r6());
    const monsoon = ctx.bags.findIndex((b) => b.name === 'Monsoon Valley Honey');
    const thursday = ctx.slots.findIndex((s) => s.date === '2026-12-17');
    expect(ctx.value[monsoon]?.[0]).toBeCloseTo(1.5, 12); // busyness 3, prefer 1, fresh 1
    expect(ctx.value[monsoon]?.[thursday]).toBeCloseTo(2, 12); // busyness 5 + important, capped
    const lowest = ctx.bags.find((b) => b.name === 'Old Estate Washed');
    expect(lowest?.prefer).toBe(0.5);
  });

  it('scoreSlots ignores slots it cannot place', () => {
    const input = r6();
    const base = scoreSlots(input, []);
    expect(scoreSlots(input, [{ date: '2030-01-01', slot: 0, bagId: bags6[0]!.id }])).toBe(base);
    expect(scoreSlots(input, [{ date: TODAY, slot: 0, bagId: 'nobody' }])).toBe(base);
  });
});

describe('seed and improve', () => {
  it('break ties by oldest roast date, then id', () => {
    const ctx = buildContext(
      synthetic([
        state(makeBag(1, { roastDate: addDays(TODAY, -10) }), 1),
        state(makeBag(2, { roastDate: addDays(TODAY, -12) }), 1),
        state(makeBag(3, { roastDate: undefined }), 1),
        state(makeBag(4, { roastDate: addDays(TODAY, -12) }), 1),
      ]),
    );
    const [b1, b2, b3, b4] = ctx.bags;
    expect(compareTies(b2!, b1!)).toBeLessThan(0);
    expect(compareTies(b2!, b4!)).toBeLessThan(0);
    expect(compareTies(b1!, b3!)).toBeLessThan(0);
    expect(compareTies(b3!, b1!)).toBeGreaterThan(0);
    expect(compareTies(b1!, b1!)).toBe(0);
  });

  it('seed avoids repeats when another bag can take the slot', () => {
    const input = synthetic([state(makeBag(1), 10), state(makeBag(2), 10)], {
      settings: { planDays: 4 },
    });
    const ctx = buildContext(input);
    const s = seed(ctx);
    for (let i = 0; i < 4; i += 1) expect(breaksGap(ctx, s.assign, s.assign[i]!, i)).toBe(false);
  });

  it('improve never lowers the seed score and stops at the move cap', () => {
    const ctx = buildContext(r6());
    const s = seed(ctx);
    const seedScore = scoreAssignment(ctx, s.assign);
    const full = improve(ctx, s.assign);
    expect(full.score).toBeGreaterThanOrEqual(seedScore);
    expect(full.movesTried).toBeLessThanOrEqual(MAX_MOVES);
    expect(full.movesKept).toBeGreaterThan(0);
    const capped = improve(ctx, s.assign, 3);
    expect(capped.movesTried).toBe(3);
    expect(improve(ctx, s.assign, 0)).toMatchObject({ movesTried: 0, score: seedScore });
  });

  it('urgency is 0 for a bag of unknown age', () => {
    const ctx = buildContext(synthetic([state(makeBag(1, { roastDate: undefined }), 99)]));
    expect(urgency(ctx.bags[0]!, 99)).toBe(0);
  });
});

describe('reasons', () => {
  it('names weekdays from the date alone', () => {
    expect(
      ['2026-12-14', '2026-12-17', '2026-12-20', '2024-01-01', '2023-12-31'].map(weekdayName),
    ).toEqual(['Monday', 'Thursday', 'Sunday', 'Monday', 'Sunday']);
  });

  it('picks the first rule that applies', () => {
    const f = {
      locked: false,
      urgentSeed: false,
      heavyDay: false,
      bestOfDay: false,
      phase: 'best' as const,
      repeats: false,
      date: TODAY,
      cupsLeft: 1,
    };
    expect(reasonKind({ ...f, locked: true, urgentSeed: true })).toBe('locked');
    expect(reasonKind({ ...f, urgentSeed: true, heavyDay: true, bestOfDay: true })).toBe('urgent');
    expect(reasonKind({ ...f, heavyDay: true, bestOfDay: true })).toBe('heavy_day');
    expect(reasonKind({ ...f, heavyDay: true })).toBe('varied');
    expect(reasonFor({ ...f, urgentSeed: true })).toBe('At its best now, with 1 cup left to use.');
    expect(reasonFor(f)).toBe(reasonText.varied('best'));
    expect(reasonFor(f)).toBe('In its best days, and it keeps the week varied.');
  });

  it('never claims more than is true of the cup', () => {
    const f = {
      locked: false,
      urgentSeed: false,
      heavyDay: false,
      bestOfDay: false,
      phase: 'best' as const,
      repeats: true,
      date: TODAY,
      cupsLeft: 4,
    };
    // Next to the same coffee: nothing about variety.
    expect(reasonFor(f)).toBe('In its best days.');
    // Not in its best days: says where it is instead.
    expect(reasonFor({ ...f, repeats: false, phase: 'resting' })).toBe(
      'Still resting, but nothing else is ready for this cup.',
    );
    expect(reasonFor({ ...f, urgentSeed: true, phase: 'fading' })).toBe(
      'Fading, with 4 cups left to use up.',
    );
    expect(reasonFor({ ...f, heavyDay: true, bestOfDay: true, phase: 'unknown' })).toBe(
      'Monday looks heavy, so it gets the best coffee you have that day.',
    );
  });

  it('knows the phase of a bag on a day from its curve', () => {
    const curve = { restDays: 7, peakEndDay: 28, fadeEndDay: 45, floor: 0.3 };
    expect([0, 6, 7, 28, 29, 45, 46].map((age) => phaseAt(curve, age))).toEqual([
      'resting',
      'resting',
      'best',
      'best',
      'fading',
      'fading',
      'past',
    ]);
    expect(phaseAt(curve, null)).toBe('unknown');
  });

  it('uses no numbers other than cups', () => {
    for (const r of plan(r6()).slots.map((s) => s.reason)) {
      expect(r.replace(/\d+ cups?/, '')).not.toMatch(/\d/);
    }
  });
});

describe('performance', () => {
  it('plans 14 days x 3 cups with 10 bags in under 50 ms', () => {
    const bags = Array.from({ length: 10 }, (_, i) =>
      state(
        makeBag(i + 1, {
          roastDate: addDays(TODAY, -3 * i),
          methodIds: i % 3 === 0 ? ['m-pour'] : [],
          origin: `Origin ${i % 4}`,
        }),
        6 + i,
      ),
    );
    const input = synthetic(bags, {
      days: makeDays(14, (i) => ({
        busyness: ((i % 5) + 1) as DayPlan['busyness'],
        brewMinutes: i % 4 === 0 ? 15 : 10,
      })),
      settings: { planDays: 14, cupsPerDay: 3, noRepeatGap: 2 },
    });
    plan(input); // warm up the JIT once
    const runs = 5;
    const start = performance.now();
    for (let i = 0; i < runs; i += 1) plan(input);
    const perRun = (performance.now() - start) / runs;
    console.log(`perf: plan 14 days x 3 cups, 10 bags: ${perRun.toFixed(2)} ms per run`);
    expect(perRun).toBeLessThan(50);
  });
});
