import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import type { Bag } from '../../../contracts';
import { noTimeText, RUNS_OUT_TEXT, SAVE_FAILED_TEXT, SKIP_TEXT } from '../components/words';
import { makeHarness, renderPlan, type Harness } from '../testing/harness';

/*
 * The clock is Monday 14 December 2026, 07:30 (TEST_NOW). The seed gives the two starter
 * methods (Pour-over 3:30, AeroPress 2:30) and default settings (7 days, 1 cup, 10 min).
 * With these three bags at their best, the real planner puts Shade Grove on Thursday until
 * Thursday turns heavy (checked in the tests below, not assumed).
 */
const FAVOURITE = 'Monsoon Valley Honey'; // rank 1, roasted 4 Dec (age 10)
const SECOND = 'Shade Grove Washed'; // rank 2, roasted 30 Nov (age 14)
const THIRD = 'Old Estate Washed'; // rank 3, roasted 2 Dec (age 12)

async function threeBags(h: Harness): Promise<Bag[]> {
  const bags = [
    await h.commands.addBag({ roastLevel: 'medium', name: FAVOURITE, roastDate: '2026-12-04' }),
    await h.commands.addBag({ roastLevel: 'medium', name: SECOND, roastDate: '2026-11-30' }),
    await h.commands.addBag({ roastLevel: 'medium', name: THIRD, roastDate: '2026-12-02' }),
  ];
  await h.planner.replan('manual');
  return bags;
}

function day(name: string) {
  return screen.getByRole('group', { name });
}

async function findDay(name: string) {
  return screen.findByRole('group', { name });
}

/** Opens a day's controls, as "Change" does. */
async function openDay(name: string) {
  const row = await findDay(name);
  const change = within(row).getByRole('button', { name: `Change ${name.split(' ')[0]}` });
  if (change.getAttribute('aria-expanded') === 'false') fireEvent.click(change);
  return row;
}

function rotationNames() {
  const list = screen.getByRole('list', { name: 'Your coffees' });
  return within(list)
    .getAllByRole('link')
    .map((link) => (link.querySelector('.text-headline') as HTMLElement).textContent);
}

/** jsdom has no layout. Stack the rows 56 px apart so dnd-kit's keyboard moves can measure them. */
function stackRows(list: HTMLElement) {
  const rows = within(list).getAllByRole('listitem');
  rows.forEach((row) => {
    row.getBoundingClientRect = () => {
      const top = within(list).getAllByRole('listitem').indexOf(row) * 56;
      return {
        x: 0,
        y: top,
        top,
        left: 0,
        right: 320,
        bottom: top + 56,
        width: 320,
        height: 56,
        toJSON() {},
      };
    };
  });
}

/** Sends a key and lets dnd-kit's measuring (effects and animation frames) settle. */
async function press(target: Element | Document, code: string, key: string) {
  await act(async () => {
    fireEvent.keyDown(target, { code, key });
    await new Promise((resolve) => setTimeout(resolve, 30));
  });
}

describe('Schedule screen', () => {
  it('shows loading states first, then the rotation in rank order', async () => {
    const h = makeHarness();
    await threeBags(h);
    renderPlan(h.deps);
    expect(screen.getByRole('heading', { level: 1, name: 'Schedule' })).toBeTruthy();
    expect(screen.getByText('Monday 14 Dec')).toBeTruthy();
    // Nothing empty while the hooks load: two polite loading regions instead.
    expect(screen.getByText('Loading your coffees')).toBeTruthy();
    expect(screen.queryByText('No coffees in your rotation yet.')).toBeNull();

    await screen.findByRole('list', { name: 'Your coffees' });
    expect(rotationNames()).toEqual([FAVOURITE, SECOND, THIRD]);
    const favourite = screen.getByRole('link', { name: new RegExp(FAVOURITE) });
    expect(favourite.textContent).toContain('Rank 1');
    // Medium curve: best from day 5 to day 28. Age 10 -> 18 days left. 250 g / 15 g = 16 doses.
    expect(favourite.textContent).toContain('At its best, 18 days left · 16 doses left');
  });

  it('opens a bag by its path when its row is tapped', async () => {
    const h = makeHarness();
    const [first] = await threeBags(h);
    const { router } = renderPlan(h.deps);
    fireEvent.click(await screen.findByRole('link', { name: new RegExp(FAVOURITE) }));
    expect(await screen.findByText('Bag page')).toBeTruthy();
    expect(router.state.location.pathname).toBe(`/stock/${first?.id}`);
  });

  it('shows resting and frozen bags in plain words', async () => {
    const h = makeHarness();
    await h.commands.addBag({ roastLevel: 'medium', name: 'Fresh Roast', roastDate: '2026-12-13' });
    const frozen = await h.commands.addBag({
      roastLevel: 'medium',
      name: 'Cold Store',
      roastDate: '2026-12-01',
    });
    await h.commands.setStorage(frozen.id, 'frozen');
    renderPlan(h.deps);
    // Age 1, rest 5 days: ready on Friday 18 Dec.
    expect((await screen.findByRole('link', { name: /Fresh Roast/ })).textContent).toContain(
      'Resting, best from Friday',
    );
    expect(screen.getByRole('link', { name: /Cold Store/ }).textContent).toContain('Frozen');
  });

  it('puts a will_go_stale warning on the matching row with its dose count', async () => {
    const h = makeHarness();
    // Age 40 on the medium curve (fades out at day 49): far more doses than days left.
    await h.commands.addBag({
      roastLevel: 'medium',
      name: 'Late Harvest',
      roastDate: '2026-11-04',
    });
    await h.commands.addBag({ roastLevel: 'medium', name: 'New Crop', roastDate: '2026-12-01' });
    const result = await h.planner.replan('manual');
    const warning = result.warnings.find((w) => w.type === 'will_go_stale');
    expect(warning).toBeTruthy();
    const doses = warning && warning.type === 'will_go_stale' ? warning.dosesWasted : 0;
    renderPlan(h.deps);
    const row = await screen.findByRole('link', { name: /Late Harvest/ });
    await waitFor(() =>
      expect(row.textContent).toContain(
        `Warning: ${doses} doses may pass their best before you get to them.`,
      ),
    );
    expect(row.textContent).toContain('Fading, use soon');
    expect(screen.getByRole('link', { name: /New Crop/ }).textContent).not.toContain('Warning');
  });

  it('shows an empty state with a link to add a coffee when there are no bags', async () => {
    const h = makeHarness();
    const { router } = renderPlan(h.deps);
    expect(await screen.findByText('No coffees in your rotation yet.')).toBeTruthy();
    fireEvent.click(screen.getByRole('link', { name: 'Add a coffee' }));
    expect(await screen.findByText('Beans page')).toBeTruthy();
    expect(router.state.location.pathname).toBe('/stock');
  });
});

describe('week planner', () => {
  it('shows seven days from today, each with labelled controls, defaults looking lighter', async () => {
    const h = makeHarness();
    await threeBags(h);
    renderPlan(h.deps);
    expect(await screen.findByText(SKIP_TEXT)).toBeTruthy();
    const week = screen.getByRole('list', { name: 'This week' });
    const groups = within(week).getAllByRole('group');
    expect(groups.map((g) => g.querySelector('h3')?.textContent)).toEqual([
      'Monday 14 Dec',
      'Tuesday 15 Dec',
      'Wednesday 16 Dec',
      'Thursday 17 Dec',
      'Friday 18 Dec',
      'Saturday 19 Dec',
      'Sunday 20 Dec',
    ]);
    const thursday = day('Thursday 17 Dec');
    // Closed: the day in one line, no controls.
    expect(thursday.textContent).toMatch(/Normal day, 10 min10 minutes to brew/);
    expect(within(thursday).queryByRole('radiogroup')).toBeNull();
    const change = within(thursday).getByRole('button', { name: 'Change Thursday' });
    expect(change.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(change);
    expect(change.getAttribute('aria-expanded')).toBe('true');
    expect(
      within(thursday).getByRole('radiogroup', { name: 'How busy is Thursday?' }),
    ).toBeTruthy();
    expect(
      within(thursday).getByRole('radio', { name: '3, normal' }).getAttribute('aria-checked'),
    ).toBe('true');
    expect(within(thursday).getByRole('switch', { name: 'Important day' })).toBeTruthy();
    expect(
      within(thursday)
        .getByRole('spinbutton', { name: 'Brew time' })
        .getAttribute('aria-valuetext'),
    ).toBe('10 minutes');
    expect(thursday.dataset.source).toBe('default');
    expect(within(thursday).getByText('Default')).toBeTruthy();
    // Each day shows its planned bag, method and the planner's reason.
    await waitFor(() => expect(thursday.textContent).toContain('Pour-over'));
    expect(thursday.textContent).toMatch(/In its best days|At its best now/);
    expect(within(thursday).getByRole('button', { name: /^Keep .+ for Thursday$/ })).toBeTruthy();
  });

  it('moves the top-ranked fitting bag to Thursday when Thursday becomes busy and important', async () => {
    const h = makeHarness();
    await threeBags(h);
    renderPlan(h.deps);
    const thursday = await findDay('Thursday 17 Dec');
    await waitFor(() => expect(thursday.textContent).toContain(SECOND));
    expect(thursday.textContent).not.toContain(FAVOURITE);

    await openDay('Thursday 17 Dec');
    fireEvent.click(within(thursday).getByRole('radio', { name: '5, very heavy' }));
    await waitFor(() =>
      expect(
        within(day('Thursday 17 Dec'))
          .getByRole('radio', { name: '5, very heavy' })
          .getAttribute('aria-checked'),
      ).toBe('true'),
    );
    fireEvent.click(within(day('Thursday 17 Dec')).getByRole('switch', { name: 'Important day' }));

    await waitFor(() => {
      const t = day('Thursday 17 Dec');
      expect(t.textContent).toContain(FAVOURITE);
      expect(t.textContent).toContain(
        "Thursday looks heavy, so it gets your favourite that's at its best.",
      );
    });
    const t = day('Thursday 17 Dec');
    expect(
      within(t).getByRole('switch', { name: 'Important day' }).getAttribute('aria-checked'),
    ).toBe('true');
    expect(t.dataset.source).toBe('manual');
    expect(within(t).getByText('Set by you')).toBeTruthy();
  });

  it("shows the no_time warning when a day's minutes drop below every method", async () => {
    const h = makeHarness();
    await threeBags(h);
    renderPlan(h.deps);
    const friday = await findDay('Friday 18 Dec');
    await waitFor(() => expect(friday.textContent).toContain('Pour-over'));
    await openDay('Friday 18 Dec');
    const minutes = within(friday).getByRole('spinbutton', { name: 'Brew time' });
    fireEvent.change(minutes, { target: { value: '2:15' } });
    fireEvent.blur(minutes);
    await waitFor(() =>
      expect(day('Friday 18 Dec').textContent).toContain(`Warning: ${noTimeText(2.25)}`),
    );
    expect(day('Friday 18 Dec').textContent).not.toMatch(/AeroPress|Pour-over/);
    // Other days keep their plan.
    expect(day('Saturday 19 Dec').textContent).toContain('Pour-over');
  });

  it('keeps a locked day on its bag after another change', async () => {
    const h = makeHarness();
    await threeBags(h);
    renderPlan(h.deps);
    const thursday = await findDay('Thursday 17 Dec');
    const lock = await within(thursday).findByRole('button', { name: /^Keep .+ for Thursday$/ });
    const kept = /^Keep (.+) for Thursday$/.exec(lock.getAttribute('aria-label') ?? '')?.[1];
    expect(kept).toBe(SECOND);
    expect(lock.getAttribute('aria-pressed')).toBe('false');
    expect(lock.querySelector('svg')?.dataset.locked).toBe('false');

    fireEvent.click(lock);
    await waitFor(() =>
      expect(
        within(day('Thursday 17 Dec'))
          .getByRole('button', { name: `Keep ${kept} for Thursday` })
          .getAttribute('aria-pressed'),
      ).toBe('true'),
    );
    expect(
      within(day('Thursday 17 Dec'))
        .getByRole('button', { name: `Keep ${kept} for Thursday` })
        .querySelector('svg')?.dataset.locked,
    ).toBe('true');

    // Unlocked, a heavy Thursday gets the favourite (test above); locked, it keeps its bag.
    await openDay('Thursday 17 Dec');
    fireEvent.click(within(day('Thursday 17 Dec')).getByRole('radio', { name: '5, very heavy' }));
    await waitFor(() => expect(day('Thursday 17 Dec').dataset.source).toBe('manual'));
    fireEvent.click(within(day('Thursday 17 Dec')).getByRole('switch', { name: 'Important day' }));
    await waitFor(() =>
      expect(
        within(day('Thursday 17 Dec'))
          .getByRole('switch', { name: 'Important day' })
          .getAttribute('aria-checked'),
      ).toBe('true'),
    );
    // Let the debounced replan run, then check the day again.
    await act(() => h.planner.replan('manual').then(() => undefined));
    await waitFor(() => {
      const w = day('Thursday 17 Dec');
      expect(w.textContent).toContain(kept);
      expect(w.textContent).not.toContain(FAVOURITE);
    });

    // Unlocking hands the day back to the planner.
    fireEvent.click(
      within(day('Thursday 17 Dec')).getByRole('button', { name: `Keep ${kept} for Thursday` }),
    );
    await waitFor(() => expect(day('Thursday 17 Dec').textContent).toContain(FAVOURITE));
  });

  it('says plainly when the coffee runs out before the week ends', async () => {
    const h = makeHarness();
    // 30 g at 15 g a dose: two cups, then nothing left to plan.
    await h.commands.addBag({
      roastLevel: 'medium',
      name: 'Last Bag',
      roastDate: '2026-12-01',
      gramsTotal: 30,
    });
    await h.planner.replan('manual');
    renderPlan(h.deps);
    await waitFor(() => expect(day('Tuesday 15 Dec').textContent).toContain('Last Bag'));
    expect(day('Wednesday 16 Dec').textContent).toContain(`Warning: ${RUNS_OUT_TEXT}`);
    expect(day('Sunday 20 Dec').textContent).toContain(RUNS_OUT_TEXT);
  });

  it('numbers the cups and names each lock when there is more than one cup a day', async () => {
    const h = makeHarness();
    await threeBags(h);
    await h.commands.updateSettings({ cupsPerDay: 2 });
    await h.planner.replan('manual');
    renderPlan(h.deps);
    const monday = await findDay('Monday 14 Dec');
    await waitFor(() => expect(monday.textContent).toContain('Cup 2: '));
    expect(
      within(monday).getByRole('button', { name: /^Keep .+ for Monday, cup 1$/ }),
    ).toBeTruthy();
    expect(
      within(monday).getByRole('button', { name: /^Keep .+ for Monday, cup 2$/ }),
    ).toBeTruthy();
  });

  it('says calmly when a change does not save', async () => {
    const h = makeHarness();
    await threeBags(h);
    const failing = {
      ...h.deps,
      commands: {
        ...h.deps.commands,
        setDayPlan: () => Promise.reject(new Error('disk full')),
      },
    };
    renderPlan(failing);
    const monday = await openDay('Monday 14 Dec');
    fireEvent.click(within(monday).getByRole('switch', { name: 'Important day' }));
    const message = await screen.findByText(SAVE_FAILED_TEXT);
    expect(message.closest('[role="status"]')?.textContent).toBe(`Warning: ${SAVE_FAILED_TEXT}`);
  });
});

describe('accessibility (jsdom checks; axe needs a browser)', () => {
  it('names every control, keeps one h1 and a heading per section and day, and has unique ids', async () => {
    const h = makeHarness();
    await threeBags(h);
    renderPlan(h.deps);
    await findDay('Sunday 20 Dec');
    await screen.findByRole('list', { name: 'Your coffees' });
    await waitFor(() => expect(day('Sunday 20 Dec').textContent).toContain('Pour-over'));
    await openDay('Monday 14 Dec');
    await openDay('Sunday 20 Dec');

    for (const role of ['button', 'link', 'radio', 'switch', 'spinbutton', 'radiogroup'] as const) {
      const all = screen.getAllByRole(role);
      expect(all.length).toBeGreaterThan(0);
      expect(screen.getAllByRole(role, { name: /\S/ })).toHaveLength(all.length);
    }
    expect(screen.getAllByRole('heading', { level: 1 }).map((x) => x.textContent)).toEqual([
      'Schedule',
    ]);
    expect(screen.getAllByRole('heading', { level: 2 }).map((x) => x.textContent)).toEqual([
      'This week',
      'Your coffees',
    ]);
    expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(7);
    // One radio group of five, one switch and one minutes field in each of the two open days.
    expect(screen.getAllByRole('radio')).toHaveLength(10);
    expect(screen.getAllByRole('switch')).toHaveLength(2);
    expect(screen.getAllByRole('spinbutton')).toHaveLength(2);

    const ids = [...document.querySelectorAll('[id]')].map((el) => el.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const el of document.querySelectorAll('[aria-labelledby]')) {
      for (const id of (el.getAttribute('aria-labelledby') ?? '').split(' ')) {
        expect(document.getElementById(id)).toBeTruthy();
      }
    }
  });

  it('sets busyness with the arrow keys and minutes with the spinbutton keys, saving each at once', async () => {
    const h = makeHarness();
    await threeBags(h);
    renderPlan(h.deps);
    const monday = await openDay('Monday 14 Dec');
    const normal = within(monday).getByRole('radio', { name: '3, normal' });
    act(() => normal.focus());
    fireEvent.keyDown(normal, { key: 'ArrowRight', code: 'ArrowRight' });
    await waitFor(() =>
      expect(
        within(day('Monday 14 Dec'))
          .getByRole('radio', { name: '4, heavy' })
          .getAttribute('aria-checked'),
      ).toBe('true'),
    );
    expect(day('Monday 14 Dec').dataset.source).toBe('manual');

    const minutes = within(day('Monday 14 Dec')).getByRole('spinbutton', { name: 'Brew time' });
    fireEvent.keyDown(minutes, { key: 'ArrowUp' });
    await waitFor(() =>
      expect(
        within(day('Monday 14 Dec'))
          .getByRole('spinbutton', { name: 'Brew time' })
          .getAttribute('aria-valuetext'),
      ).toBe('10 minutes 30 seconds'),
    );
    // Monday keeps the busyness just set: each change patches only its own field.
    expect(
      within(day('Monday 14 Dec'))
        .getByRole('radio', { name: '4, heavy' })
        .getAttribute('aria-checked'),
    ).toBe('true');
  });
});

describe('links into the screen', () => {
  it("/plan#today opens today's controls and leaves the other days closed", async () => {
    const h = makeHarness();
    await threeBags(h);
    renderPlan(h.deps, '/plan#today');
    const monday = await findDay('Monday 14 Dec');
    expect(within(monday).getByRole('radiogroup', { name: 'How busy is Monday?' })).toBeTruthy();
    expect(within(day('Tuesday 15 Dec')).queryByRole('radiogroup')).toBeNull();
  });

  it('/plan#rank starts in reorder mode with focus on its instructions', async () => {
    const h = makeHarness();
    await threeBags(h);
    renderPlan(h.deps, '/plan#rank');
    const list = await screen.findByRole('list', { name: 'Your coffees, favourite first' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(3);
    expect(document.activeElement).toBe(screen.getByText(/Put your favourite first/));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(rotationNames()).toEqual([FAVOURITE, SECOND, THIRD]));
  });
});

describe('reordering the rotation', () => {
  it('reorders by keyboard on the drag handle, saves the new ranks and returns focus', async () => {
    const h = makeHarness();
    await threeBags(h);
    renderPlan(h.deps);
    await screen.findByRole('list', { name: 'Your coffees' });

    fireEvent.click(screen.getByRole('button', { name: 'Reorder' }));
    const intro = screen.getByText(/Put your favourite first/);
    await waitFor(() => expect(document.activeElement).toBe(intro));
    const sortable = screen.getByRole('list', { name: 'Your coffees, favourite first' });
    stackRows(sortable);

    const handle = within(sortable).getByRole('button', { name: `Reorder ${FAVOURITE}` });
    handle.focus();
    await press(handle, 'Space', ' ');
    await press(document, 'ArrowDown', 'ArrowDown');
    await press(document, 'Space', ' ');
    expect(document.body.textContent).toContain(`${FAVOURITE} dropped at position 2 of 3.`);
    await waitFor(() =>
      expect(
        within(sortable)
          .getAllByRole('listitem')
          .map((li) => li.textContent?.replace(/^\d+/, '')),
      ).toEqual([SECOND, FAVOURITE, THIRD]),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Save order' }));
    await waitFor(() => expect(rotationNames()).toEqual([SECOND, FAVOURITE, THIRD]));
    expect(screen.getByRole('link', { name: new RegExp(SECOND) }).textContent).toContain('Rank 1');
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Reorder' })),
    );
    const stored = await h.db.bags.toArray();
    expect(stored.sort((a, b) => a.rank - b.rank).map((b) => b.name)).toEqual([
      SECOND,
      FAVOURITE,
      THIRD,
    ]);
  });

  it('reorders with the Move buttons too, and Cancel leaves the ranks alone', async () => {
    const h = makeHarness();
    await threeBags(h);
    renderPlan(h.deps);
    await screen.findByRole('list', { name: 'Your coffees' });

    fireEvent.click(screen.getByRole('button', { name: 'Reorder' }));
    fireEvent.click(screen.getByRole('button', { name: `Move ${THIRD} up` }));
    const sortable = screen.getByRole('list', { name: 'Your coffees, favourite first' });
    expect(
      within(sortable)
        .getAllByRole('listitem')
        .map((li) => li.textContent?.replace(/^\d+/, '')),
    ).toEqual([FAVOURITE, THIRD, SECOND]);
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(rotationNames()).toEqual([FAVOURITE, SECOND, THIRD]));
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Reorder' })),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Reorder' }));
    fireEvent.click(screen.getByRole('button', { name: `Move ${THIRD} up` }));
    fireEvent.click(screen.getByRole('button', { name: 'Save order' }));
    await waitFor(() => expect(rotationNames()).toEqual([FAVOURITE, THIRD, SECOND]));
  });

  it('keeps the new order and says so when saving fails', async () => {
    const h = makeHarness();
    await threeBags(h);
    const failing = {
      ...h.deps,
      commands: { ...h.deps.commands, setRanks: () => Promise.reject(new Error('disk full')) },
    };
    renderPlan(failing);
    await screen.findByRole('list', { name: 'Your coffees' });
    fireEvent.click(screen.getByRole('button', { name: 'Reorder' }));
    fireEvent.click(screen.getByRole('button', { name: `Move ${THIRD} up` }));
    fireEvent.click(screen.getByRole('button', { name: 'Save order' }));
    expect((await screen.findByRole('alert')).textContent).toContain("didn't save");
    expect(screen.getByRole('list', { name: 'Your coffees, favourite first' })).toBeTruthy();
    expect(
      within(screen.getByRole('list', { name: 'Your coffees, favourite first' }))
        .getAllByRole('listitem')
        .map((li) => li.textContent?.replace(/^\d+/, '')),
    ).toEqual([FAVOURITE, THIRD, SECOND]);
  });

  it('has no Reorder to do with a single bag', async () => {
    const h = makeHarness();
    await h.commands.addBag({ roastLevel: 'medium', name: 'Only One', roastDate: '2026-12-01' });
    renderPlan(h.deps);
    await screen.findByRole('list', { name: 'Your coffees' });
    expect((screen.getByRole('button', { name: 'Reorder' }) as HTMLButtonElement).disabled).toBe(
      true,
    );
  });
});
