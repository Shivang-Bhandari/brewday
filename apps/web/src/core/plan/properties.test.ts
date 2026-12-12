/**
 * Property tests (brief 2.9) on random rotations of 1 to 10 bags, with random days, methods,
 * settings and locked slots.
 */
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { addDays } from '../../contracts';
import type { Assignment, Bag, BrewMethod, DayPlan, PlanInput, Settings } from '../../contracts';
import { ageDays } from '../freshness';
import { plan } from '.';
import { improve } from './improve';
import { HEAVY_DAY_WEIGHT } from './reasons';
import { buildContext, fitsSlot, scoreAssignment } from './score';
import { seed } from './seed';

const T = '2026-12-01T07:00:00+05:30';
const TODAY = '2026-12-14';
const RUNS = 300;

const methodArb = fc.record({
  name: fc.constantFrom('Pour-over', 'AeroPress', 'Espresso', 'French press'),
  minutes: fc.integer({ min: 1, max: 15 }),
});

const bagArb = fc.record({
  roastAgo: fc.option(fc.integer({ min: 0, max: 70 }), { nil: undefined }),
  ageChip: fc.option(
    fc.constantFrom('this_week', 'two_weeks', 'three_to_four_weeks', 'older', 'unknown'),
    {
      nil: undefined,
    },
  ),
  roastLevel: fc.option(fc.constantFrom('light', 'medium', 'dark'), { nil: undefined }),
  restDays: fc.integer({ min: 0, max: 10 }),
  peakLen: fc.integer({ min: 0, max: 30 }),
  fadeLen: fc.integer({ min: 0, max: 30 }),
  floor: fc.double({ min: 0, max: 0.6, noNaN: true }),
  doses: fc.integer({ min: 0, max: 25 }),
  storage: fc.constantFrom('sealed', 'open', 'open', 'frozen'),
  status: fc.constantFrom('resting', 'in_rotation', 'in_rotation', 'finished'),
  frozenDays: fc.integer({ min: 0, max: 10 }),
  methodMask: fc.integer({ min: 0, max: 15 }),
  origin: fc.constantFrom(undefined, '', 'Coorg', 'Araku'),
  process: fc.constantFrom(undefined, 'Washed', 'Natural'),
});

const dayArb = fc.record({
  busyness: fc.constantFrom(1, 2, 3, 4, 5),
  important: fc.boolean(),
  brewMinutes: fc.integer({ min: 0, max: 16 }),
});

const scenarioArb = fc
  .record({
    bags: fc.array(bagArb, { minLength: 1, maxLength: 10 }),
    methods: fc.array(methodArb, { minLength: 1, maxLength: 4 }),
    days: fc.array(dayArb, { minLength: 1, maxLength: 10 }),
    cupsPerDay: fc.integer({ min: 1, max: 3 }),
    noRepeatGap: fc.integer({ min: 0, max: 3 }),
    varietyWeight: fc.double({ min: 0, max: 1, noNaN: true }),
    defaultMethod: fc.integer({ min: -1, max: 3 }),
    lockPicks: fc.array(fc.tuple(fc.nat(), fc.nat(), fc.nat()), { maxLength: 6 }),
    rankOrder: fc.array(fc.nat(), { minLength: 10, maxLength: 10 }),
  })
  .map((s): PlanInput => {
    const methods: BrewMethod[] = s.methods.map((m, i) => ({
      id: `m-${i}`,
      createdAt: T,
      updatedAt: T,
      ...m,
    }));
    // Ranks: a shuffled 1..n among the bags.
    const order = s.bags
      .map((_, i) => i)
      .sort((a, b) => (s.rankOrder[a] ?? 0) - (s.rankOrder[b] ?? 0) || a - b);
    const bags = s.bags.map((g, i) => {
      const bag: Bag = {
        id: `bag-${String(i).padStart(2, '0')}`,
        createdAt: T,
        updatedAt: T,
        name: `Bag ${i}`,
        origin: g.origin,
        process: g.process,
        roastLevel: g.roastLevel,
        roastDate: g.roastAgo === undefined ? undefined : addDays(TODAY, -g.roastAgo),
        ageChip: g.ageChip,
        gramsTotal: 250,
        doseGrams: 15,
        rank: order.indexOf(i) + 1,
        methodIds: methods.filter((_, k) => (g.methodMask >> k) & 1).map((m) => m.id),
        freshness: {
          restDays: g.restDays,
          peakEndDay: g.restDays + g.peakLen,
          fadeEndDay: g.restDays + g.peakLen + g.fadeLen,
          floor: g.floor,
        },
        storage: g.storage,
        frozenDays: g.frozenDays,
        status: g.status,
      };
      return { bag, gramsLeft: g.doses * 15, dosesLeft: g.doses, ageDays: ageDays(bag, TODAY) };
    });
    const days: DayPlan[] = s.days.map((d, i) => ({
      id: `day-${i}`,
      createdAt: T,
      updatedAt: T,
      date: addDays(TODAY, i),
      busyness: d.busyness as DayPlan['busyness'],
      important: d.important,
      brewMinutes: d.brewMinutes,
      source: 'manual',
    }));
    const settings: Settings = {
      id: 'settings',
      createdAt: T,
      updatedAt: T,
      planDays: days.length,
      cupsPerDay: s.cupsPerDay,
      maxBagsInRotation: 10,
      noRepeatGap: s.noRepeatGap,
      varietyWeight: s.varietyWeight,
      defaultBrewMinutes: 10,
      defaultDoseGrams: 15,
      defaultMethodId: s.defaultMethod >= 0 ? methods[s.defaultMethod]?.id : undefined,
      onboardingDone: true,
    };
    // Locks: pick slots and bags, but never more locks for a bag than its doses (as the data
    // layer guarantees), and at most one lock per slot.
    const used = new Map<string, number>();
    const taken = new Set<string>();
    const locked: Assignment[] = [];
    for (const [d, c, b] of s.lockPicks) {
      const day = days[d % days.length];
      const st = bags[b % bags.length];
      const m = methods[(d + b) % methods.length];
      if (!day || !st || !m) continue;
      const slot = c % s.cupsPerDay;
      const key = `${day.date}#${slot}`;
      const n = used.get(st.bag.id) ?? 0;
      if (taken.has(key) || n >= st.dosesLeft) continue;
      taken.add(key);
      used.set(st.bag.id, n + 1);
      locked.push({
        id: `lock-${locked.length}`,
        createdAt: T,
        updatedAt: T,
        date: day.date,
        slot,
        bagId: st.bag.id,
        methodId: m.id,
        locked: true,
        reason: 'You picked this one.',
        generatedAt: T,
      });
    }
    return { today: TODAY, days, bags, methods, locked, settings };
  });

describe('planner properties', () => {
  it('never gives a bag more slots than its doses', () => {
    fc.assert(
      fc.property(scenarioArb, (input) => {
        const result = plan(input);
        const counts = new Map<string, number>();
        for (const s of result.slots) counts.set(s.bagId, (counts.get(s.bagId) ?? 0) + 1);
        for (const st of input.bags)
          expect(counts.get(st.bag.id) ?? 0).toBeLessThanOrEqual(st.dosesLeft);
      }),
      { numRuns: RUNS },
    );
  });

  it('keeps every locked slot unchanged', () => {
    fc.assert(
      fc.property(scenarioArb, (input) => {
        const result = plan(input);
        for (const l of input.locked) {
          expect(result.slots).toContainEqual(
            expect.objectContaining({
              date: l.date,
              slot: l.slot,
              bagId: l.bagId,
              methodId: l.methodId,
              locked: true,
            }),
          );
        }
        expect(result.slots.filter((s) => s.locked)).toHaveLength(input.locked.length);
      }),
      { numRuns: RUNS },
    );
  });

  it('never plans a method longer than the day allows, or one the bag does not take', () => {
    fc.assert(
      fc.property(scenarioArb, (input) => {
        const result = plan(input);
        const days = new Map(input.days.map((d) => [d.date, d]));
        const methods = new Map(input.methods.map((m) => [m.id, m]));
        const bags = new Map(input.bags.map((s) => [s.bag.id, s.bag]));
        for (const s of result.slots.filter((x) => !x.locked)) {
          const m = methods.get(s.methodId);
          const d = days.get(s.date);
          const b = bags.get(s.bagId);
          expect(m && d && b).toBeTruthy();
          if (!m || !d || !b) continue;
          expect(m.minutes).toBeLessThanOrEqual(d.brewMinutes);
          if (b.methodIds.length > 0) expect(b.methodIds).toContain(m.id);
          expect(b.status).not.toBe('finished');
          expect(b.storage).not.toBe('frozen');
        }
      }),
      { numRuns: RUNS },
    );
  });

  it('gives deeply equal output for the same input', () => {
    fc.assert(
      fc.property(scenarioArb, (input) => {
        const copy = structuredClone(input);
        expect(plan(copy)).toEqual(plan(input));
      }),
      { numRuns: RUNS },
    );
  });

  it('never scores the improved plan below the seed', () => {
    fc.assert(
      fc.property(scenarioArb, (input) => {
        const ctx = buildContext(input);
        const s = seed(ctx);
        const seedScore = scoreAssignment(ctx, s.assign);
        const best = improve(ctx, s.assign, undefined, s.pinned);
        expect(best.score).toBeGreaterThanOrEqual(seedScore);
        expect(plan(input).score).toBeCloseTo(best.score, 9);
      }),
      { numRuns: RUNS },
    );
  });

  it('gives every heavy day without a locked cup its best bag in the first cup', () => {
    fc.assert(
      fc.property(scenarioArb, (input) => {
        const ctx = buildContext(input);
        const s = seed(ctx);
        const result = plan(input);
        for (const si of s.pinned) {
          const sl = ctx.slots[si]!;
          const day = ctx.days[sl.dayIndex]!;
          expect(day.weight).toBeGreaterThanOrEqual(HEAVY_DAY_WEIGHT);
          const picked = result.slots.find((p) => p.date === sl.date && p.slot === sl.slot);
          const bi = ctx.bags.findIndex((b) => b.id === picked?.bagId);
          expect(bi).toBe(s.assign[si]);
          // With one heavy day and no locks, the pin is the day's best bag outright.
          if (s.pinned.size !== 1 || input.locked.length > 0) continue;
          const q = ctx.bags[bi]!.quality[sl.dayIndex] ?? 0;
          for (const b of ctx.bags) {
            if (!fitsSlot(ctx, b.index, si) || b.doses === 0) continue;
            expect(b.quality[sl.dayIndex] ?? 0).toBeLessThanOrEqual(q + 1e-12);
          }
        }
      }),
      { numRuns: RUNS },
    );
  });

  it('fills every slot it can, and explains every gap with a warning', () => {
    fc.assert(
      fc.property(scenarioArb, (input) => {
        const result = plan(input);
        const filled = new Set(result.slots.map((s) => `${s.date}#${s.slot}`));
        const gapDates = new Set<string>();
        for (const w of result.warnings)
          if (w.type === 'runs_out' || w.type === 'no_time') gapDates.add(w.date);
        for (const d of input.days) {
          for (let c = 0; c < input.settings.cupsPerDay; c += 1) {
            if (!filled.has(`${d.date}#${c}`)) expect(gapDates.has(d.date)).toBe(true);
          }
        }
      }),
      { numRuns: RUNS },
    );
  });
});
