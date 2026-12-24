/*
 * The Today screen on the real data layer and the real core, over fake-indexeddb
 * (wave 2 brief 2.4). "Today" is Monday 14 December 2026.
 */
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { Bag, LogEntry, SwapReason } from '../../../contracts';
import { SWAP_REASONS } from '../components/words';
import { makeHarness, renderToday, TODAY, TOMORROW, type Harness } from '../testing/harness';

let h: Harness;

beforeEach(() => {
  h = makeHarness();
});

afterEach(async () => {
  cleanup();
  await h.dispose();
});

/** A rested bag (roasted 13 days before today), in rotation. */
function addRested(name: string, extra: Partial<Parameters<Harness['cmd']['addBag']>[0]> = {}) {
  return h.cmd.addBag({ roastLevel: 'medium', name, roastDate: '2026-12-01', ...extra });
}

async function todayBagId(slot = 0): Promise<string> {
  const row = await h.db.assignments.where('[date+slot]').equals([TODAY, slot]).first();
  if (!row) throw new Error(`no assignment for slot ${slot}`);
  return row.bagId;
}

async function bagById(id: string): Promise<Bag> {
  const bag = await h.db.bags.get(id);
  if (!bag) throw new Error(`no bag ${id}`);
  return bag;
}

/** The cup cards, in order (the toast viewport is also a region, so filter on <section>). */
function cupCards(): HTMLElement[] {
  return screen.queryAllByRole('region').filter((r) => r.tagName === 'SECTION');
}

function card(name: string) {
  return screen.getByRole('region', { name });
}

async function findCard(name: string) {
  return screen.findByRole('region', { name });
}

function tomorrowLine() {
  return screen.getByText('Tomorrow:', { exact: false }).closest('p')?.textContent ?? '';
}

async function logOf<T extends LogEntry['type']>(type: T) {
  return (await h.db.log.toArray()).filter(
    (e): e is Extract<LogEntry, { type: T }> => e.type === type,
  );
}

describe('loading', () => {
  it('shows a loading status, not an empty state, until every hook has loaded', async () => {
    await addRested('Kenya AA');
    renderToday({
      ...h.deps,
      hooks: { ...h.deps.hooks, useWarnings: () => undefined },
    });
    expect(screen.getByRole('heading', { level: 1, name: 'Today' })).toBeTruthy();
    expect(screen.getByRole('status').textContent).toContain("Loading today's coffee");
    // Give the other live queries time to settle: still loading, no empty state.
    await act(async () => {
      await new Promise((r) => setTimeout(r, 50));
    });
    expect(screen.queryByText('All your coffees are finished.')).toBeNull();
    expect(cupCards()).toHaveLength(0);
  });
});

describe('cards', () => {
  it('shows one card per cup: name, roaster, method and dose, reason, freshness and stock', async () => {
    await h.cmd.updateSettings({ cupsPerDay: 2 });
    await addRested('Kenya AA', { roaster: 'Blue Tokai' });
    await addRested('Ethiopia Guji', { roaster: 'Subko' });
    await h.planner.replan('manual');
    renderToday(h.deps);

    const first = await todayBagId(0);
    const second = await todayBagId(1);
    const rows = await h.db.assignments.where('date').equals(TODAY).sortBy('slot');
    const methods = new Map((await h.db.methods.toArray()).map((m) => [m.id, m.name]));

    await waitFor(() => expect(cupCards()).toHaveLength(2));
    for (const [slot, bagId] of [first, second].entries()) {
      const bag = await bagById(bagId);
      const region = cupCards()[slot] as HTMLElement;
      expect(within(region).getByRole('heading', { level: 2 }).textContent).toBe(bag.name);
      const text = region.textContent ?? '';
      expect(text).toContain(`Cup ${slot + 1} · ${bag.roaster}`);
      expect(text).toContain(`${methods.get(rows[slot]?.methodId ?? '')}, 15 g`);
      expect(text).toContain(rows[slot]?.reason ?? 'missing');
      expect(text).toContain('In its best days');
      expect(within(region).getByRole('button', { name: 'Brewed it' })).toBeTruthy();
      expect(within(region).getByRole('button', { name: 'Swap' })).toBeTruthy();
    }
    expect(cupCards().every((r) => r.textContent?.includes(' g left, '))).toBe(true);
    expect(tomorrowLine()).toMatch(/^Tomorrow: .+, then .+$/);
  });

  it('names a single cup without a "Cup 1" label and shows tomorrow with its method', async () => {
    await addRested('Kenya AA');
    await addRested('Ethiopia Guji');
    await h.planner.replan('manual');
    renderToday(h.deps);
    const bag = await bagById(await todayBagId());
    const region = await findCard(bag.name);
    expect(region.textContent).not.toContain('Cup 1');
    expect(tomorrowLine()).toMatch(/^Tomorrow: .+, (AeroPress|Pour-over)$/);
  });
});

describe('Brewed it and Undo', () => {
  it('logs a brew, undoes it, and shows the right grams and doses after each step', async () => {
    // Two doses in the bag: before the data-layer fix, the planner counted today's
    // brewed (locked) dose twice and left tomorrow empty.
    const bag = await addRested('Kenya AA', { roaster: 'Blue Tokai', gramsTotal: 30 });
    await h.planner.replan('manual');
    renderToday(h.deps);

    const region = await findCard('Kenya AA');
    expect(within(region).getByText('30 g left, 2 doses')).toBeTruthy();
    expect(tomorrowLine()).toContain('Kenya AA');

    // Step 1: brew.
    fireEvent.click(within(region).getByRole('button', { name: 'Brewed it' }));
    await waitFor(() =>
      expect(within(card('Kenya AA')).getByText('15 g left, 1 dose')).toBeTruthy(),
    );
    expect(within(card('Kenya AA')).getByText('Brewed')).toBe(document.activeElement);
    expect(within(card('Kenya AA')).queryByRole('button', { name: 'Brewed it' })).toBeNull();
    expect(await logOf('brewed')).toHaveLength(1);
    // The plan after the brew still has the last dose for tomorrow.
    await h.planner.replan('manual');
    await waitFor(() => expect(tomorrowLine()).toContain('Kenya AA'));
    const tomorrowRow = await h.db.assignments.where('[date+slot]').equals([TOMORROW, 0]).first();
    expect(tomorrowRow?.bagId).toBe(bag.id);
    expect((await h.planner.replan('manual')).warnings).not.toContainEqual({
      type: 'runs_out',
      date: TOMORROW,
    });

    // Step 2: undo from the card, where it stays for the rest of the day.
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Undo brewing Kenya AA' }));
    });
    await waitFor(() =>
      expect(within(card('Kenya AA')).getByText('30 g left, 2 doses')).toBeTruthy(),
    );
    const brewButton = within(card('Kenya AA')).getByRole('button', { name: 'Brewed it' });
    await waitFor(() => expect(document.activeElement).toBe(brewButton));
    expect(await logOf('unbrewed')).toHaveLength(1);
    await h.planner.replan('manual');
    await waitFor(() => expect(tomorrowLine()).toContain('Kenya AA'));
    expect(within(card('Kenya AA')).getByText('30 g left, 2 doses')).toBeTruthy();
  });

  it('Brewed it then Undo leaves grams left unchanged on a full bag', async () => {
    await addRested('Kenya AA');
    await h.planner.replan('manual');
    renderToday(h.deps);
    const region = await findCard('Kenya AA');
    fireEvent.click(within(region).getByRole('button', { name: 'Brewed it' }));
    await waitFor(() =>
      expect(within(card('Kenya AA')).getByText('235 g left, 15 doses')).toBeTruthy(),
    );
    await act(async () => {
      fireEvent.click(await screen.findByRole('button', { name: 'Undo brewing Kenya AA' }));
    });
    await waitFor(() =>
      expect(within(card('Kenya AA')).getByText('250 g left, 16 doses')).toBeTruthy(),
    );
  });

  it('brewing the last dose finishes the bag and the next plan no longer uses it', async () => {
    const last = await addRested('Last Dose', { gramsTotal: 15 });
    const other = await addRested('Ethiopia Guji');
    await h.planner.replan('manual');
    // Make sure the one-dose bag is today's cup.
    if ((await todayBagId()) !== last.id) await h.cmd.swap(TODAY, 0, last.id);
    renderToday(h.deps);

    const region = await findCard('Last Dose');
    fireEvent.click(within(region).getByRole('button', { name: 'Brewed it' }));
    await waitFor(() =>
      expect(within(card('Last Dose')).getByText('This bag is finished.')).toBeTruthy(),
    );
    expect((await bagById(last.id)).status).toBe('finished');

    await h.planner.replan('manual');
    const future = await h.db.assignments.where('date').above(TODAY).toArray();
    expect(future.length).toBeGreaterThan(0);
    expect(future.every((a) => a.bagId === other.id)).toBe(true);
    await waitFor(() => expect(tomorrowLine()).toContain('Ethiopia Guji'));
  });

  it('shows a calm message when the brew does not save', async () => {
    await addRested('Kenya AA');
    await h.planner.replan('manual');
    renderToday({
      ...h.deps,
      commands: { ...h.deps.commands, logBrewed: () => Promise.reject(new Error('disk full')) },
    });
    fireEvent.click(within(await findCard('Kenya AA')).getByRole('button', { name: 'Brewed it' }));
    expect(await screen.findByText("That didn't save. Try again.")).toBeTruthy();
    expect(within(card('Kenya AA')).getByRole('button', { name: 'Brewed it' })).toBeTruthy();
  });
});

describe('how today is set', () => {
  it('says how heavy today is and links to the control, until every cup is brewed', async () => {
    await addRested('Kenya AA');
    await h.cmd.setDayPlan(TODAY, { busyness: 5, important: true });
    await h.planner.replan('manual');
    renderToday(h.deps);
    await findCard('Kenya AA');
    expect(screen.getByText('Today:', { exact: false }).closest('p')?.textContent).toBe(
      'Today: Very heavy day, important, 10 minutes to brew',
    );
    expect(screen.getByRole('link', { name: 'Change today' }).getAttribute('href')).toBe(
      '/plan#today',
    );
    fireEvent.click(within(card('Kenya AA')).getByRole('button', { name: 'Brewed it' }));
    await waitFor(() => expect(screen.queryByRole('link', { name: 'Change today' })).toBeNull());
  });
});

describe('rating', () => {
  it('records a thumbs up, and lets a mis-tap be changed', async () => {
    const bag = await addRested('Kenya AA');
    await h.planner.replan('manual');
    renderToday(h.deps);
    fireEvent.click(within(await findCard('Kenya AA')).getByRole('button', { name: 'Brewed it' }));
    const group = await screen.findByRole('group', { name: 'How was it? Optional' });
    const up = within(group).getByRole('button', { name: 'I liked it' });
    const down = within(group).getByRole('button', { name: 'Not for me' });
    expect(up.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(up);
    expect((await screen.findByText('You liked it.')).getAttribute('role')).toBe('status');
    expect(up.getAttribute('aria-pressed')).toBe('true');
    // The same thumb again records nothing new.
    fireEvent.click(up);
    expect(await logOf('rated')).toEqual([
      expect.objectContaining({ bagId: bag.id, date: TODAY, thumbs: 'up' }),
    ]);
    fireEvent.click(down);
    expect(await screen.findByText('Not one for you today.')).toBeTruthy();
    expect(down.getAttribute('aria-pressed')).toBe('true');
    expect(up.getAttribute('aria-pressed')).toBe('false');
    expect((await logOf('rated')).map((e) => e.thumbs).sort()).toEqual(['down', 'up']);
  });

  it('records a thumbs down', async () => {
    await addRested('Kenya AA');
    await h.planner.replan('manual');
    renderToday(h.deps);
    fireEvent.click(within(await findCard('Kenya AA')).getByRole('button', { name: 'Brewed it' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Not for me' }));
    expect(await screen.findByText('Not one for you today.')).toBeTruthy();
    expect((await logOf('rated'))[0]?.thumbs).toBe('down');
  });
});

describe('swap sheet', () => {
  /** Three rested bags; returns them with today's bag first. */
  async function threeBags() {
    const bags = [
      await addRested('Kenya AA'),
      await addRested('Ethiopia Guji'),
      await addRested('Colombia Huila'),
    ];
    await h.planner.replan('manual');
    const current = await todayBagId();
    const first = bags.find((b) => b.id === current);
    if (!first) throw new Error('today is not one of the bags');
    return { current: first, others: bags.filter((b) => b.id !== current) };
  }

  async function openSheet(currentName: string) {
    fireEvent.click(within(await findCard(currentName)).getByRole('button', { name: 'Swap' }));
    return screen.findByRole('dialog', { name: 'Swap this cup' });
  }

  it.each(SWAP_REASONS.map((r) => [r.value, r.label] as [SwapReason, string]))(
    'swapping with the reason %s writes the right log entry',
    async (reason, label) => {
      const { current, others } = await threeBags();
      const chosen = others[0] as Bag;
      renderToday(h.deps);
      const dialog = await openSheet(current.name);
      fireEvent.click(within(dialog).getByRole('button', { name: new RegExp(`^${chosen.name}`) }));
      fireEvent.click(await within(dialog).findByRole('radio', { name: label }));
      await act(async () => {
        fireEvent.click(within(dialog).getByRole('button', { name: `Swap to ${chosen.name}` }));
      });
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
      expect(await logOf('swapped')).toEqual([
        expect.objectContaining({
          date: TODAY,
          slot: 0,
          recommendedBagId: current.id,
          chosenBagId: chosen.id,
          reason,
        }),
      ]);
      const region = await findCard(chosen.name);
      expect(region.textContent).toContain('You picked this one.');
      // Focus returns to the Swap button of the same cup.
      await waitFor(() =>
        expect(document.activeElement).toBe(within(region).getByRole('button', { name: 'Swap' })),
      );
    },
  );

  it('swaps without a reason, and says so', async () => {
    const { current, others } = await threeBags();
    const chosen = others[1] as Bag;
    renderToday(h.deps);
    const dialog = await openSheet(current.name);
    fireEvent.click(within(dialog).getByRole('button', { name: new RegExp(`^${chosen.name}`) }));
    await act(async () => {
      fireEvent.click(
        await within(dialog).findByRole('button', { name: `Swap to ${chosen.name}` }),
      );
    });
    expect(await screen.findByText(`Swapped to ${chosen.name}.`)).toBeTruthy();
    await findCard(chosen.name);
    const [entry] = await logOf('swapped');
    expect(entry?.chosenBagId).toBe(chosen.id);
    expect(entry && 'reason' in entry).toBe(false);
  });

  it('"Ran out" finishes the recommended bag', async () => {
    const { current, others } = await threeBags();
    renderToday(h.deps);
    const dialog = await openSheet(current.name);
    fireEvent.click(
      within(dialog).getByRole('button', { name: new RegExp(`^${others[0]?.name}`) }),
    );
    fireEvent.click(await within(dialog).findByRole('radio', { name: 'Ran out' }));
    // Says what else it does before it is saved.
    expect(within(dialog).getByText(`${current.name} will be marked as finished.`)).toBeTruthy();
    await act(async () => {
      fireEvent.click(within(dialog).getByRole('button', { name: /^Swap to / }));
    });
    await waitFor(async () => expect((await bagById(current.id)).status).toBe('finished'));
    expect((await bagById(others[0]?.id ?? '')).status).toBe('in_rotation');
  });

  it('"No time" lowers today\'s brew minutes to the quickest method', async () => {
    const { current, others } = await threeBags();
    renderToday(h.deps);
    const dialog = await openSheet(current.name);
    fireEvent.click(
      within(dialog).getByRole('button', { name: new RegExp(`^${others[0]?.name}`) }),
    );
    fireEvent.click(await within(dialog).findByRole('radio', { name: 'No time' }));
    expect(
      within(dialog).getByText("Today's brew time will drop to your quickest method."),
    ).toBeTruthy();
    await act(async () => {
      fireEvent.click(within(dialog).getByRole('button', { name: /^Swap to / }));
    });
    await waitFor(async () => {
      const day = await h.db.dayPlans.where('date').equals(TODAY).first();
      expect(day?.brewMinutes).toBe(2.5); // AeroPress, the quicker of the two seeded methods
    });
    expect(await findCard(others[0]?.name ?? '')).toBeTruthy();
    expect(within(card(others[0]?.name ?? '')).getByText(/^AeroPress, 15 g$/)).toBeTruthy();
  });

  it('lists ready bags in rank order, then resting ones, then the ones that cannot be used and why', async () => {
    const methods = await h.db.methods.toArray();
    const pourOver = methods.find((m) => m.name === 'Pour-over');
    if (!pourOver) throw new Error('seeded Pour-over missing');
    const a = await addRested('Kenya AA');
    const b = await addRested('Ethiopia Guji', { gramsTotal: 100 });
    await h.cmd.addBag({ roastLevel: 'medium', name: 'Too Fresh', roastDate: '2026-12-13' }); // resting
    await addRested('In The Freezer', { storage: 'frozen' });
    await addRested('Slow Only', { methodIds: [pourOver.id] }); // 3:30 does not fit 2:30
    await h.cmd.setDayPlan(TODAY, { brewMinutes: 2.5 });
    const c = await addRested('Colombia Huila');
    await h.planner.replan('manual');
    await h.cmd.swap(TODAY, 0, a.id); // pin today's cup on Kenya AA
    await h.planner.replan('manual');
    renderToday(h.deps);

    const dialog = await openSheet('Kenya AA');
    const list = within(dialog).getByRole('list', { name: 'Other coffees' });
    const rows = within(list).getAllByRole('button');
    expect(rows.map((r) => r.textContent)).toEqual([
      `${b.name}In its best days, 15 days left. 6 doses left`,
      `${c.name}In its best days, 15 days left. 16 doses left`,
    ]);
    const resting = within(dialog).getByRole('list', { name: 'Still resting' });
    expect(
      within(resting)
        .getAllByRole('button')
        .map((x) => x.textContent),
    ).toEqual(['Too FreshResting, at its best in 4 days. 16 doses left']);
    const blocked = within(dialog).getByRole('list', { name: 'Not today' });
    expect(within(blocked).queryAllByRole('button')).toEqual([]);
    expect(
      within(blocked)
        .getAllByRole('listitem')
        .map((x) => x.textContent),
    ).toEqual([
      'In The FreezerIn the freezer',
      'Slow OnlyTakes longer than the 2 minutes 30 seconds set for today',
    ]);

    // Escape closes the sheet and changes nothing.
    const before = await h.db.log.count();
    fireEvent.keyDown(dialog, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(await h.db.log.count()).toBe(before);
    expect(await todayBagId()).toBe(a.id);
    expect(document.activeElement).toBe(
      within(card('Kenya AA')).getByRole('button', { name: 'Swap' }),
    );
  });

  it('moves focus to the reason step after choosing, and back to the list on Back', async () => {
    const { current, others } = await threeBags();
    renderToday(h.deps);
    const dialog = await openSheet(current.name);
    fireEvent.click(
      within(dialog).getByRole('button', { name: new RegExp(`^${others[0]?.name}`) }),
    );
    const heading = await within(dialog).findByRole('heading', {
      name: `${others[0]?.name} it is. Why the change?`,
    });
    await waitFor(() => expect(document.activeElement).toBe(heading));
    expect(within(dialog).getByRole('radiogroup', { name: 'Reason (optional)' })).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Back' }));
    const firstRow = await within(dialog).findByRole('button', {
      name: new RegExp(`^${others[0]?.name}`),
    });
    await waitFor(() => expect(document.activeElement).toBe(firstRow));
  });

  it('says so when there is no other coffee', async () => {
    await addRested('Kenya AA');
    await h.planner.replan('manual');
    renderToday(h.deps);
    const dialog = await openSheet('Kenya AA');
    expect(within(dialog).getByText('There is no other coffee to swap to.')).toBeTruthy();
  });

  it('keeps the sheet open with a calm message when the swap does not save', async () => {
    const { current, others } = await threeBags();
    renderToday({
      ...h.deps,
      commands: { ...h.deps.commands, swap: () => Promise.reject(new Error('disk full')) },
    });
    const dialog = await openSheet(current.name);
    fireEvent.click(
      within(dialog).getByRole('button', { name: new RegExp(`^${others[0]?.name}`) }),
    );
    await act(async () => {
      fireEvent.click(await within(dialog).findByRole('button', { name: /^Swap to / }));
    });
    expect((await within(dialog).findByRole('alert')).textContent).toBe(
      "That didn't save. Try again.",
    );
    expect(screen.getByRole('dialog', { name: 'Swap this cup' })).toBeTruthy();
  });
});

describe('empty and broken states', () => {
  it('no coffee left for a cup: says so and links to Beans', async () => {
    await addRested('In The Freezer', { storage: 'frozen' });
    await h.planner.replan('manual');
    const { router } = renderToday(h.deps);
    const region = await findCard('Nothing planned for this cup');
    expect(region.textContent).toContain('There is no coffee left for this cup.');
    fireEvent.click(within(region).getByRole('link', { name: 'Add a coffee in Beans' }));
    expect(await screen.findByRole('heading', { name: 'Beans page' })).toBeTruthy();
    expect(router.state.location.pathname).toBe('/stock');
  });

  it("no method fits today's time: says so and links to Schedule", async () => {
    await addRested('Kenya AA');
    await h.cmd.setDayPlan(TODAY, { brewMinutes: 1 });
    await h.planner.replan('manual');
    const { router } = renderToday(h.deps);
    const region = await findCard('Nothing planned for this cup');
    expect(region.textContent).toContain('None of your brew methods fits the time set for today.');
    fireEvent.click(within(region).getByRole('link', { name: "Change today's time in Schedule" }));
    expect(await screen.findByRole('heading', { name: 'Schedule page' })).toBeTruthy();
    expect(router.state.location.pathname).toBe('/plan');
  });

  it('no pick yet (plan not made): links to Schedule', async () => {
    await addRested('Kenya AA');
    renderToday(h.deps);
    const region = await findCard('Nothing planned for this cup');
    expect(region.textContent).toContain('There is no pick for this cup yet.');
    expect(within(region).getByRole('link', { name: 'Open Schedule' }).getAttribute('href')).toBe(
      '/plan',
    );
  });

  it('names the cup when a second cup has no pick', async () => {
    await h.cmd.updateSettings({ cupsPerDay: 2 });
    await addRested('Kenya AA', { gramsTotal: 15 });
    await h.planner.replan('manual');
    renderToday(h.deps);
    expect(await findCard('Cup 2: nothing planned')).toBeTruthy();
  });

  it('all bags finished: an empty state with "Add a coffee" linking to Beans', async () => {
    const bag = await addRested('Kenya AA');
    await h.cmd.finishBag(bag.id);
    await h.planner.replan('manual');
    const { router } = renderToday(h.deps);
    expect(await screen.findByText('All your coffees are finished.')).toBeTruthy();
    fireEvent.click(screen.getByRole('link', { name: 'Add a coffee' }));
    expect(await screen.findByRole('heading', { name: 'Beans page' })).toBeTruthy();
    expect(router.state.location.pathname).toBe('/stock');
  });

  it("keeps today's brewed card above the empty state when that brew finished the last bag", async () => {
    await addRested('Kenya AA', { gramsTotal: 15 });
    await h.planner.replan('manual');
    renderToday(h.deps);
    fireEvent.click(within(await findCard('Kenya AA')).getByRole('button', { name: 'Brewed it' }));
    expect(await screen.findByText('All your coffees are finished.')).toBeTruthy();
    expect(within(card('Kenya AA')).getByText('Brewed')).toBeTruthy();
    // Undo brings the bag back.
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Undo brewing Kenya AA' }));
    });
    // Undo writes, then the debounced replan runs; give both time under a full parallel run.
    await waitFor(() => expect(screen.queryByText('All your coffees are finished.')).toBeNull(), {
      timeout: 5000,
    });
    await waitFor(
      () => expect(within(card('Kenya AA')).getByText('15 g left, 1 dose')).toBeTruthy(),
      { timeout: 5000 },
    );
  });

  it('shows warnings as banners with a link: one coffee links to Beans', async () => {
    await addRested('Kenya AA', { gramsTotal: 30 });
    await h.planner.replan('manual');
    renderToday(h.deps);
    await findCard('Kenya AA');
    const small = screen
      .getByText('With one coffee there is little to plan. Add another when you have one.')
      .closest('div');
    expect(within(small as HTMLElement).getByRole('link', { name: 'Open Beans' })).toBeTruthy();
    expect(screen.getByText(/There is no coffee left to plan from Wednesday on\./)).toBeTruthy();
  });

  it('shows a stale warning with a link to Schedule', async () => {
    await h.cmd.addBag({
      roastLevel: 'medium',
      name: 'Old Estate',
      roastDate: '2026-11-01',
      gramsTotal: 1000,
    });
    await addRested('Kenya AA');
    await h.planner.replan('manual');
    renderToday(h.deps);
    const text = await screen.findByText(
      /^Old Estate will pass its best with about \d+ doses? still in the bag\.$/,
    );
    expect(
      within(text.closest('div') as HTMLElement).getByRole('link', { name: 'Open Schedule' }),
    ).toBeTruthy();
  });
});

describe('accessibility and the date', () => {
  it('names every control, has one h1, and heads each cup with its coffee', async () => {
    await addRested('Kenya AA', { gramsTotal: 30 });
    await h.planner.replan('manual');
    renderToday(h.deps);
    await findCard('Kenya AA');
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    for (const el of [...screen.getAllByRole('button'), ...screen.getAllByRole('link')]) {
      expect(el.textContent?.trim() || el.getAttribute('aria-label')).toBeTruthy();
    }
    fireEvent.click(within(card('Kenya AA')).getByRole('button', { name: 'Brewed it' }));
    await screen.findByRole('group', { name: 'How was it? Optional' });
    for (const el of screen.getAllByRole('button')) {
      expect(el.textContent?.trim() || el.getAttribute('aria-label')).toBeTruthy();
    }
  });

  it('moves to the new date when the page becomes visible on another day', async () => {
    let now = new Date(2026, 11, 14, 23, 50);
    renderToday({ ...h.deps, now: () => now });
    expect(await screen.findByText(/^Monday,? 14 Dec$/)).toBeTruthy();
    now = new Date(2026, 11, 15, 7, 0);
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(await screen.findByText(/^Tuesday,? 15 Dec$/)).toBeTruthy();
  });

  it('moves to the new date at midnight while the page stays open and visible', async () => {
    // A clock that starts two seconds before midnight and runs in real time.
    const start = Date.now();
    const base = new Date(2026, 11, 14, 23, 59, 58).getTime();
    renderToday({ ...h.deps, now: () => new Date(base + (Date.now() - start)) });
    expect(await screen.findByText(/^Monday,? 14 Dec$/)).toBeTruthy();
    expect(document.visibilityState).toBe('visible');
    expect(
      await screen.findByText(/^Tuesday,? 15 Dec$/, undefined, { timeout: 8000 }),
    ).toBeTruthy();
  });
});
