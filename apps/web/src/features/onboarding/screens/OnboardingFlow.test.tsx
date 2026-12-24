import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

import type { DataCommands } from '../../../contracts';
import { STORAGE_KEY } from '../hooks/flowState';
import {
  click,
  closeEnv,
  heading1,
  installDomPolyfills,
  makeEnv,
  press,
  renderFlow,
  stackRows,
  unnamedControls,
  type TestEnv,
} from '../testing/harness';

beforeAll(installDomPolyfills);

let env: TestEnv | undefined;
afterEach(async () => {
  cleanup();
  if (env) await closeEnv(env);
  env = undefined;
});

/** Step 1: cups and method, then Next. */
async function doBrewStep(cups = '2 cups', method = /AeroPress/) {
  await heading1('Welcome to Brewday');
  await screen.findByRole('radio', { name: method });
  await click(cups, 'radio');
  await click(method, 'radio');
  expect(unnamedControls()).toEqual([]);
  await click('Next');
  await heading1('Add your coffees');
}

/**
 * Step 2: one row per name, each with the "2 weeks" chip, then Next. A roast level given
 * for a row is picked; light, the default, is checked on every row before that.
 */
async function doCoffeesStep(names: string[], roast: Record<number, string> = {}) {
  for (let i = 2; i < names.length; i++) await click('Add another coffee');
  const rows = screen.getAllByRole('group').filter((g) => g.tagName === 'FIELDSET');
  expect(rows).toHaveLength(names.length);
  names.forEach((name, i) => {
    const row = rows[i]!;
    fireEvent.change(within(row).getByRole('textbox', { name: 'Name' }), {
      target: { value: name },
    });
    fireEvent.click(within(row).getByRole('radio', { name: '2 weeks' }));
    expect(within(row).getByRole('radio', { name: 'Light' }).getAttribute('aria-checked')).toBe(
      'true',
    );
    const level = roast[i];
    if (level) fireEvent.click(within(row).getByRole('radio', { name: level }));
  });
  expect(unnamedControls()).toEqual([]);
  await click('Next');
  await heading1('Rank them');
}

function rankedNames(): string[] {
  const list = screen.getByRole('list', { name: 'Your coffees, favourite first' });
  return within(list)
    .getAllByRole('listitem')
    .map((li) => li.textContent?.replace(/^\d+/, '') ?? '');
}

async function activeBagsByRank(e: TestEnv) {
  const bags = await e.db.bags.toArray();
  return bags
    .filter((b) => b.status !== 'finished')
    .sort((a, b) => a.rank - b.rank)
    .map((b) => b.name);
}

describe('the full first-time flow', () => {
  it('with 2 coffees ends on Today with onboarding done, ranks as moved and the hard day saved', async () => {
    env = makeEnv();
    const { router } = renderFlow(env);
    await doBrewStep();
    await waitFor(async () => expect((await env!.db.settings.toArray())[0]?.cupsPerDay).toBe(2));

    await doCoffeesStep(['Monsoon Valley Honey', 'Shade Grove Washed'], { 1: 'Dark' });
    expect(router.state.location.pathname).toBe('/onboarding/rank');
    await click('Move Monsoon Valley Honey down');
    expect(rankedNames()).toEqual(['Shade Grove Washed', 'Monsoon Valley Honey']);
    await click('Next');

    await heading1('Mark the hard days');
    // Nothing from steps 2 to 4 is written before step 5.
    expect(await env.db.bags.count()).toBe(0);
    expect(unnamedControls()).toEqual([]);
    await click('Thursday 17 December', 'switch');
    await click('Show my week');

    await heading1('Your first pick');
    expect(router.state.location.pathname).toBe('/onboarding/reveal');
    // Before noon the first pick is today's (the test clock reads 07:30).
    expect(await screen.findByText(/^Today ·/)).toBeTruthy();
    const week = screen.getByRole('list', { name: 'Your week' });
    expect(within(week).getAllByRole('listitem').length).toBeGreaterThan(0);
    expect(await activeBagsByRank(env)).toEqual(['Shade Grove Washed', 'Monsoon Valley Honey']);
    const roastLevels = Object.fromEntries(
      (await env.db.bags.toArray()).map((b) => [b.name, b.roastLevel]),
    );
    expect(roastLevels).toEqual({ 'Monsoon Valley Honey': 'light', 'Shade Grove Washed': 'dark' });
    const thursday = (await env.db.dayPlans.toArray()).find((d) => d.date === '2026-12-17');
    expect(thursday).toMatchObject({ busyness: 5, important: true, source: 'manual' });
    expect((await env.db.settings.toArray())[0]?.onboardingDone).toBe(false);

    await click('Start');
    await heading1('Today');
    expect(router.state.location.pathname).toBe('/');
    expect((await env.db.settings.toArray())[0]?.onboardingDone).toBe(true);
    expect(env.storage.getItem(STORAGE_KEY)).toBeNull();
  });

  it('with 6 coffees saves all six in the ranked order, a frozen one as frozen', async () => {
    env = makeEnv();
    renderFlow(env);
    await doBrewStep('1 cup', /Pour-over/);
    const names = ['Alpha', 'Bravo', 'Charlie', 'Delta', 'Echo', 'Foxtrot'];
    await doCoffeesStep(names.slice(0, 6));
    // Back to step 2 to mark Foxtrot frozen; the drafts are all still there.
    await click('Back');
    await heading1('Add your coffees');
    const rows = screen.getAllByRole('group').filter((g) => g.tagName === 'FIELDSET');
    fireEvent.click(within(rows[5]!).getByRole('radio', { name: 'Frozen' }));
    await click('Next');
    await heading1('Rank them');

    await click('Move Foxtrot up');
    await click('Move Alpha down');
    const order = ['Bravo', 'Alpha', 'Charlie', 'Delta', 'Foxtrot', 'Echo'];
    expect(rankedNames()).toEqual(order);
    await click('Next');
    await heading1('Mark the hard days');
    await click('Skip');

    await heading1('Your first pick');
    expect(await activeBagsByRank(env)).toEqual(order);
    const foxtrot = (await env.db.bags.toArray()).find((b) => b.name === 'Foxtrot');
    expect(foxtrot?.storage).toBe('frozen');
    expect((await env.db.dayPlans.toArray()).filter((d) => d.source === 'manual')).toHaveLength(0);
    await click('Start');
    await heading1('Today');
    expect((await env.db.settings.toArray())[0]?.onboardingDone).toBe(true);
  });
});

describe('rank step by keyboard', () => {
  it('Space lifts, an arrow moves, Space drops, and the new order is saved', async () => {
    env = makeEnv();
    renderFlow(env);
    await doBrewStep();
    await doCoffeesStep(['Monsoon Valley Honey', 'Shade Grove Washed', 'Old Estate Washed']);

    stackRows();
    const handle = screen.getByRole('button', { name: 'Reorder Monsoon Valley Honey' });
    handle.focus();
    await press(handle, 'Space', ' ');
    await press(document, 'ArrowDown', 'ArrowDown');
    await press(document, 'Space', ' ');
    expect(document.body.textContent).toContain('Monsoon Valley Honey dropped at position 2 of 3.');
    expect(rankedNames()).toEqual([
      'Shade Grove Washed',
      'Monsoon Valley Honey',
      'Old Estate Washed',
    ]);

    await click('Next');
    await heading1('Mark the hard days');
    await click('Show my week');
    await heading1('Your first pick');
    expect(await activeBagsByRank(env)).toEqual([
      'Shade Grove Washed',
      'Monsoon Valley Honey',
      'Old Estate Washed',
    ]);
  });
});

describe('focus', () => {
  it('moves to the new step title after Next and Back', async () => {
    env = makeEnv();
    renderFlow(env);
    await doBrewStep();
    await waitFor(() =>
      expect(document.activeElement).toBe(
        screen.getByRole('heading', { level: 1, name: 'Add your coffees' }),
      ),
    );
    await click('Back');
    const title = await heading1('Welcome to Brewday');
    await waitFor(() => expect(document.activeElement).toBe(title));
  });
});

describe('reload', () => {
  it('on step 3 resumes on step 3 with the drafts intact', async () => {
    env = makeEnv();
    const first = renderFlow(env);
    await doBrewStep();
    await doCoffeesStep(['Monsoon Valley Honey', 'Shade Grove Washed']);
    await click('Move Monsoon Valley Honey down');
    first.unmount();

    // A reload: the router starts again at /onboarding, the session storage stays.
    const second = renderFlow(env, '/onboarding');
    await heading1('Rank them');
    expect(rankedNames()).toEqual(['Shade Grove Washed', 'Monsoon Valley Honey']);
    await waitFor(() => expect(second.router.state.location.pathname).toBe('/onboarding/rank'));
  });

  it('never lets a typed address skip ahead', async () => {
    env = makeEnv();
    const { router } = renderFlow(env, '/onboarding/reveal');
    await heading1('Welcome to Brewday');
    await waitFor(() => expect(router.state.location.pathname).toBe('/onboarding'));
  });

  it('follows the browser Back button to the step before', async () => {
    env = makeEnv();
    const { router } = renderFlow(env);
    await doBrewStep();
    await doCoffeesStep(['Monsoon Valley Honey', 'Shade Grove Washed']);
    await router.navigate(-1);
    await heading1('Add your coffees');
    expect(
      screen.getAllByRole('textbox', { name: 'Name' }).map((i) => (i as HTMLInputElement).value),
    ).toEqual(['Monsoon Valley Honey', 'Shade Grove Washed']);
  });
});

describe('a write failure in step 5', () => {
  it('keeps the person on step 4 with a retry banner and the drafts, and the retry adds no bag twice', async () => {
    let calls = 0;
    env = makeEnv({
      commands: (real): DataCommands => ({
        ...real,
        addBag: (input) => {
          calls += 1;
          if (calls === 2) return Promise.reject(new Error('Disk full'));
          return real.addBag(input);
        },
      }),
    });
    renderFlow(env);
    await doBrewStep();
    await doCoffeesStep(['Monsoon Valley Honey', 'Shade Grove Washed']);
    await click('Next');
    await heading1('Mark the hard days');
    await click('Show my week');

    expect(await screen.findByText(/could not be saved just now/)).toBeTruthy();
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Mark the hard days');
    expect(await env.db.bags.count()).toBe(1);

    // The drafts are intact.
    await click('Back');
    await heading1('Rank them');
    expect(rankedNames()).toEqual(['Monsoon Valley Honey', 'Shade Grove Washed']);
    await click('Next');
    await heading1('Mark the hard days');

    await click('Show my week');
    await heading1('Your first pick');
    expect(await activeBagsByRank(env)).toEqual(['Monsoon Valley Honey', 'Shade Grove Washed']);
    expect(calls).toBe(3);
  });

  it('offers Try again on the banner itself', async () => {
    let fail = true;
    env = makeEnv({
      commands: (real): DataCommands => ({
        ...real,
        setRanks: (ids) => (fail ? Promise.reject(new Error('Busy')) : real.setRanks(ids)),
      }),
    });
    renderFlow(env);
    await doBrewStep();
    await doCoffeesStep(['Monsoon Valley Honey', 'Shade Grove Washed']);
    await click('Next');
    await heading1('Mark the hard days');
    await click('Show my week');
    await screen.findByText(/could not be saved just now/);
    fail = false;
    await click('Try again');
    await heading1('Your first pick');
    expect(await env.db.bags.count()).toBe(2);
  });
});

describe('step 1 and 2 details', () => {
  it('adds a new brew method and saves it as the default with its minutes', async () => {
    env = makeEnv();
    renderFlow(env);
    await heading1('Welcome to Brewday');
    await screen.findByRole('radio', { name: /AeroPress/ });
    await click('Another method', 'radio');
    const next = screen.getByRole('button', { name: 'Next' }) as HTMLButtonElement;
    expect(next.disabled).toBe(true);
    fireEvent.change(screen.getByRole('textbox', { name: 'Method name' }), {
      target: { value: 'French press' },
    });
    await click('Increase Time it takes');
    expect(unnamedControls()).toEqual([]);
    await click('Next');
    await heading1('Add your coffees');
    const methods = await env.db.methods.toArray();
    const press = methods.find((m) => m.name === 'French press');
    expect(press?.minutes).toBe(5.5);
    const settings = (await env.db.settings.toArray())[0];
    expect(settings).toMatchObject({ defaultMethodId: press?.id, defaultBrewMinutes: 5.5 });
  });

  it('starts with one coffee, passing over the ranking both ways', async () => {
    env = makeEnv();
    renderFlow(env);
    await doBrewStep();
    const names = screen.getAllByRole('textbox', { name: 'Name' });
    fireEvent.change(names[0]!, { target: { value: 'Monsoon Valley Honey' } });
    await click('Next');
    await heading1('Mark the hard days');
    await click('Back');
    await heading1('Add your coffees');
    await click('Next');
    await heading1('Mark the hard days');
    await click('Skip');
    await heading1('Your first pick');
    expect((await env.db.bags.toArray()).map((b) => b.name)).toEqual(['Monsoon Valley Honey']);
    expect(await screen.findByText(/With one coffee there is little to sort/)).toBeTruthy();
  });

  it('unlocks Next at one named coffee, and keeps an exact roast date', async () => {
    env = makeEnv();
    renderFlow(env);
    await doBrewStep();
    const next = () => screen.getByRole('button', { name: 'Next' }) as HTMLButtonElement;
    expect(next().disabled).toBe(true);
    expect(screen.getByText('Name one coffee to go on.')).toBeTruthy();
    const names = screen.getAllByRole('textbox', { name: 'Name' });
    fireEvent.change(names[0]!, { target: { value: 'Monsoon Valley Honey' } });
    expect(next().disabled).toBe(false);
    expect(screen.queryByText('Name one coffee to go on.')).toBeNull();

    const rows = screen.getAllByRole('group').filter((g) => g.tagName === 'FIELDSET');
    fireEvent.click(within(rows[0]!).getByRole('button', { name: 'Add exact date' }));
    const date = await screen.findByLabelText('Roast date');
    await waitFor(() => expect(document.activeElement).toBe(date));
    fireEvent.change(date, { target: { value: '2026-12-01' } });
    // A future date is refused.
    fireEvent.change(date, { target: { value: '2026-12-20' } });
    expect(screen.getByText('A roast date cannot be in the future.')).toBeTruthy();
    fireEvent.change(date, { target: { value: '2026-12-01' } });

    fireEvent.change(names[1]!, { target: { value: 'Shade Grove Washed' } });
    await click('Add another coffee');
    // The new row's name field takes focus; left blank, it is dropped on Next.
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getAllByRole('textbox', { name: 'Name' })[2]),
    );
    expect(next().disabled).toBe(false);
    await click('Next');
    await heading1('Rank them');
    expect(rankedNames()).toEqual(['Monsoon Valley Honey', 'Shade Grove Washed']);
    await click('Next');
    await heading1('Mark the hard days');
    await click('Skip');
    await heading1('Your first pick');
    const monsoon = (await env.db.bags.toArray()).find((b) => b.name === 'Monsoon Valley Honey');
    expect(monsoon?.roastDate).toBe('2026-12-01');
  });

  it('removes a coffee row', async () => {
    env = makeEnv();
    renderFlow(env);
    await doBrewStep();
    await click('Add another coffee');
    expect(screen.getAllByRole('textbox', { name: 'Name' })).toHaveLength(3);
    fireEvent.change(screen.getAllByRole('textbox', { name: 'Name' })[2]!, {
      target: { value: 'Old Estate Washed' },
    });
    await click('Remove Old Estate Washed');
    expect(screen.getAllByRole('textbox', { name: 'Name' })).toHaveLength(2);
  });
});

describe('the reveal', () => {
  it('after noon shows tomorrow, the Home Screen card on iPhone Safari, and the one-coffee offer', async () => {
    env = makeEnv({
      now: new Date(2026, 11, 14, 15, 0, 0, 0),
      isIosBrowser: true,
      hooks: (real) => ({
        ...real,
        useWarnings: () => [{ type: 'small_rotation', bagCount: 1 }],
      }),
    });
    renderFlow(env);
    await doBrewStep();
    await doCoffeesStep(['Monsoon Valley Honey', 'Shade Grove Washed']);
    await click('Next');
    await heading1('Mark the hard days');
    await click('Show my week');
    await heading1('Your first pick');

    expect(await screen.findByText(/^Tomorrow ·/)).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Keep your coffees on this device' })).toBeTruthy();
    expect(screen.getByText(/little to sort/)).toBeTruthy();
    expect(unnamedControls()).toEqual([]);

    // "Add another coffee" goes back to step 2 with the saved coffees shown as added.
    await click('Add another coffee');
    await heading1('Add your coffees');
    expect(screen.getAllByText('(added)')).toHaveLength(2);
    await click('Add another coffee');
    fireEvent.change(screen.getByRole('textbox', { name: 'Name' }), {
      target: { value: 'Old Estate Washed' },
    });
    await click('Next');
    await heading1('Rank them');
    await click('Next');
    await heading1('Mark the hard days');
    await click('Show my week');
    await heading1('Your first pick');
    expect(await activeBagsByRank(env)).toEqual([
      'Monsoon Valley Honey',
      'Shade Grove Washed',
      'Old Estate Washed',
    ]);
  });

  it('shows no Home Screen card elsewhere', async () => {
    env = makeEnv();
    renderFlow(env);
    await doBrewStep();
    await doCoffeesStep(['Monsoon Valley Honey', 'Shade Grove Washed']);
    await click('Next');
    await heading1('Mark the hard days');
    await click('Show my week');
    await heading1('Your first pick');
    expect(screen.queryByRole('heading', { name: 'Keep your coffees on this device' })).toBeNull();
  });
});
