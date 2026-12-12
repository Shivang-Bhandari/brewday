/**
 * The 7-day plans for the wave 0 fixtures, for the owner to judge (brief section 6).
 * Always checks the plans are valid; prints them only when BREWDAY_PRINT_PLANS=1.
 */
import { describe, expect, it } from 'vitest';

import type { Bag, LogEntry, PlanInput, PlanResult } from '../../contracts';
import { FIXTURE_TODAY, logSample, rotation1, rotation6 } from '../../fixtures';
import { defaultCurve } from '../freshness';
import { bagState } from '../stock';
import { plan } from '.';
import { weekdayName } from './reasons';

function input(
  r: typeof rotation6 | typeof rotation1,
  log: readonly LogEntry[],
  bags?: Bag[],
): PlanInput {
  return {
    today: FIXTURE_TODAY,
    days: [...r.dayPlans],
    bags: (bags ?? [...r.bags]).map((b) => bagState(b, log, FIXTURE_TODAY)),
    methods: [...r.methods],
    locked: [],
    settings: r.settings,
  };
}

function describePlan(title: string, inp: PlanInput, result: PlanResult): string {
  const name = new Map(inp.bags.map((s) => [s.bag.id, s.bag.name]));
  const method = new Map(inp.methods.map((m) => [m.id, m.name]));
  const lines = [`== ${title} ==`, 'Bags in:'];
  for (const s of inp.bags) {
    lines.push(
      `  rank ${s.bag.rank} ${s.bag.name} (${s.bag.storage}, ${s.bag.status}, age ${s.ageDays ?? '?'}, ${s.dosesLeft} doses, curve ${JSON.stringify(s.bag.freshness)})`,
    );
  }
  lines.push('Plan:');
  for (const s of result.slots) {
    lines.push(
      `  ${s.date} ${weekdayName(s.date).slice(0, 3)} cup ${s.slot}: ${name.get(s.bagId)} [${method.get(s.methodId)}] - ${s.reason}`,
    );
  }
  lines.push('Warnings:');
  for (const w of result.warnings) {
    const label =
      'bagId' in w ? `${w.type} ${name.get(w.bagId)} (${w.dosesWasted} doses)` : JSON.stringify(w);
    lines.push(`  ${label}`);
  }
  if (result.warnings.length === 0) lines.push('  (none)');
  lines.push(`Score: ${result.score.toFixed(4)}`);
  return lines.join('\n');
}

const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env;
const PRINT = env?.BREWDAY_PRINT_PLANS === '1';

const cases: [string, PlanInput][] = [
  ['rotation6 with logSample', input(rotation6, logSample)],
  ['rotation1 (no log)', input(rotation1, [])],
  [
    'rotation6 with logSample, bag curves replaced by core.defaultCurve(roastLevel)',
    input(
      rotation6,
      logSample,
      rotation6.bags.map((b) => ({ ...b, freshness: defaultCurve(b.roastLevel) })),
    ),
  ],
];

describe('fixture plans', () => {
  it.each(cases)('%s gives a plan', (title, inp) => {
    const result = plan(inp);
    expect(result.slots.length).toBeGreaterThan(0);
    if (PRINT) console.log(describePlan(title, inp, result));
  });
});
