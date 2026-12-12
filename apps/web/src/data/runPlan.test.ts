/**
 * runPlan and the planner worker (wave 3 brief section 2).
 *
 * jsdom has no Worker, so these tests talk to the worker's exposed API over a real
 * MessageChannel with Comlink: every plan input and result crosses a structured clone,
 * as it would between the main thread and a Web Worker. The main-thread fallback is the
 * path jsdom takes by default, and it is tested on its own.
 */
import { expose } from 'comlink';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { Assignment, CoreApi, PlanInput } from '../contracts';
import { bagState, core } from '../core';
import { bags6, dayPlans6, FIXTURE_TODAY, logSample, methods6, settings6 } from '../fixtures';
import { plannerWorkerApi } from '../worker/api';
import { createPlanRunner, runPlan, WORKER_FALLBACK_MESSAGE } from './planner';
import type { PlannerWorkerEndpoint } from './planner';
import { createFakeCore } from './testing/fakeCore';

/** The rotation6 fixture as a full plan input, with a log and one locked slot. */
function fixtureInput(): PlanInput {
  const bags = bags6
    .filter((b) => b.status !== 'finished')
    .map((b) => bagState(b, logSample, FIXTURE_TODAY));
  const locked: Assignment[] = [
    {
      id: '00000000-0000-4000-8000-000000000901',
      createdAt: '2026-12-14T07:00:00+05:30',
      updatedAt: '2026-12-14T07:00:00+05:30',
      date: '2026-12-15',
      slot: 0,
      bagId: bags6[2]!.id,
      methodId: methods6[0]!.id,
      locked: true,
      reason: 'You chose this.',
      generatedAt: '2026-12-14T07:00:00+05:30',
    },
  ];
  return {
    today: FIXTURE_TODAY,
    days: [...dayPlans6],
    bags,
    methods: [...methods6],
    locked,
    settings: settings6,
  };
}

const open: MessagePort[] = [];

/** A worker stand-in: the real exposed API on the far side of a MessageChannel. */
function channelWorker(): PlannerWorkerEndpoint {
  const { port1, port2 } = new MessageChannel();
  open.push(port1, port2);
  expose(plannerWorkerApi, port2 as unknown as PlannerWorkerEndpoint);
  return port1 as unknown as PlannerWorkerEndpoint;
}

/** A worker that never answers and can be made to fail as if its script did not load. */
function silentWorker() {
  const target = new EventTarget();
  const endpoint = Object.assign(target, {
    postMessage: vi.fn(),
    terminate: vi.fn(),
  }) as unknown as PlannerWorkerEndpoint & { terminate: ReturnType<typeof vi.fn> };
  const failToLoad = () => target.dispatchEvent(new Event('error'));
  return { endpoint, failToLoad };
}

/** A CoreApi whose plan must not be called (the worker should do the work). */
function untouchableCore(): CoreApi {
  return createFakeCore({
    plan: () => {
      throw new Error('main thread core.plan should not run');
    },
  });
}

afterEach(() => {
  for (const port of open.splice(0)) port.close();
});

describe('plan input and result are plain data', () => {
  it('a fixture input survives structured cloning, and the clone plans to an equal result', () => {
    const input = fixtureInput();
    const cloned = structuredClone(input);
    expect(cloned).toEqual(input);

    const direct = core.plan(input);
    const fromClone = core.plan(cloned);
    expect(fromClone).toEqual(direct);
    expect(direct.slots.length).toBeGreaterThan(0);
    expect(structuredClone(direct)).toEqual(direct);
  });
});

describe('the worker module', () => {
  it('exposes plan(input), which is core.plan', () => {
    const input = fixtureInput();
    expect(plannerWorkerApi.plan(input)).toEqual(core.plan(input));
  });
});

describe('runPlan through the worker', () => {
  it('plans across a message channel with an equal result, without the main-thread core', async () => {
    const warn = vi.fn();
    const run = createPlanRunner({ createWorker: channelWorker, warn });
    const input = fixtureInput();
    const result = await run(input, untouchableCore());
    expect(result).toEqual(core.plan(structuredClone(input)));
    expect(warn).not.toHaveBeenCalled();
  });

  it('starts the worker lazily, and only once', async () => {
    const createWorker = vi.fn(channelWorker);
    const run = createPlanRunner({ createWorker, warn: vi.fn() });
    expect(createWorker).not.toHaveBeenCalled();
    const input = fixtureInput();
    await run(input, untouchableCore());
    await Promise.all([run(input, untouchableCore()), run(input, untouchableCore())]);
    expect(createWorker).toHaveBeenCalledTimes(1);
  });

  it('turns an error thrown by the planner in the worker into a rejection, not a fallback', async () => {
    const warn = vi.fn();
    const run = createPlanRunner({ createWorker: channelWorker, warn });
    const broken = { marker: true } as unknown as PlanInput; // core.plan cannot read this
    const main = createFakeCore();
    await expect(run(broken, main)).rejects.toThrow();
    expect(main.planCalls).toEqual([]);
    expect(warn).not.toHaveBeenCalled();
  });
});

describe('main-thread fallback', () => {
  it('runs on the main thread when the worker cannot be created, and logs once', async () => {
    const warn = vi.fn();
    const createWorker = vi.fn(() => {
      throw new Error('blocked by settings');
    });
    const run = createPlanRunner({ createWorker, warn });
    const main = createFakeCore({ plan: () => ({ slots: [], warnings: [], score: 3 }) });
    const input = fixtureInput();
    await expect(run(input, main)).resolves.toEqual({ slots: [], warnings: [], score: 3 });
    await expect(run(input, main)).resolves.toEqual({ slots: [], warnings: [], score: 3 });
    expect(main.planCalls).toEqual([input, input]);
    expect(createWorker).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledWith(WORKER_FALLBACK_MESSAGE, expect.any(Error));
  });

  it('runs on the main thread where there is no Worker at all (jsdom, old browsers)', async () => {
    expect(typeof Worker).toBe('undefined');
    const warn = vi.fn();
    const run = createPlanRunner({ warn });
    const input = fixtureInput();
    await expect(run(input, core)).resolves.toEqual(core.plan(input));
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('finishes a waiting plan on the main thread when the worker fails to load', async () => {
    const warn = vi.fn();
    const { endpoint, failToLoad } = silentWorker();
    const run = createPlanRunner({ createWorker: () => endpoint, warn });
    const input = fixtureInput();
    const pending = run(input, core);
    await Promise.resolve();
    failToLoad();
    await expect(pending).resolves.toEqual(core.plan(input));
    expect(endpoint.terminate).toHaveBeenCalledTimes(1);
    // Later plans go straight to the main thread; still one message in all.
    await expect(run(input, core)).resolves.toEqual(core.plan(input));
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('keeps the shared runPlan behaviour: a throw from core.plan is a rejection', async () => {
    const spy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const bad = createFakeCore({
      plan: () => {
        throw new Error('nope');
      },
    });
    await expect(runPlan(fixtureInput(), bad)).rejects.toThrow('nope');
    spy.mockRestore();
  });
});
