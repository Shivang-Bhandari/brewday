import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { addDays, todayLocal } from '../../../contracts';
import { core } from '../../../core';
import { makeHarness, renderStock, START, type Harness } from '../testing/harness';

let h: Harness;

beforeEach(() => {
  h = makeHarness();
});

afterEach(async () => {
  cleanup();
  await h.db.delete();
});

async function openBag(
  name = 'Kenya AA',
  extra: Parameters<Harness['commands']['addBag']>[0] = { name },
) {
  const bag = await h.commands.addBag({
    roastLevel: 'medium',
    ageChip: 'two_weeks',
    ...extra,
    name,
  });
  const view = renderStock(h, `/stock/${bag.id}`);
  await screen.findByRole('heading', { level: 1, name });
  return { bag, ...view };
}

const section = (name: string) => screen.getByRole('region', { name });

describe('Bag page', () => {
  it('shows freshness, grams and doses left, with a link back to the list', async () => {
    await openBag('Kenya AA', { name: 'Kenya AA', roaster: 'Blue Tokai' });
    expect(screen.getByText('BLUE TOKAI', { exact: false })).toBeTruthy();
    expect(await screen.findByText('250 g left of 250 g · 16 doses left')).toBeTruthy();
    expect(screen.getByText(/In its best days/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'All beans' }).getAttribute('href')).toBe('/stock');
  });

  it('says so calmly when the bag does not exist', async () => {
    renderStock(h, '/stock/00000000-0000-4000-8000-000000000009');
    expect(await screen.findByText('This coffee is not here any more.')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Back to Beans' }).getAttribute('href')).toBe('/stock');
  });

  it('freezing then unfreezing a bag adds the days it was frozen', async () => {
    const { bag } = await openBag('Kenya AA', { name: 'Kenya AA', roastDate: '2026-11-30' });
    fireEvent.click(within(section('Storage')).getByRole('radio', { name: 'Frozen' }));
    await waitFor(async () => expect((await h.db.bags.get(bag.id))!.storage).toBe('frozen'));
    expect(await screen.findByText(/In the freezer, paused at day 14/)).toBeTruthy();

    // Five days later, it comes out of the freezer.
    h.setNow(new Date(2026, 11, 19, 8, 0));
    fireEvent.click(within(section('Storage')).getByRole('radio', { name: 'Open' }));
    expect(await screen.findByText(/5 days in the freezer so far/)).toBeTruthy();
    const saved = (await h.db.bags.get(bag.id))!;
    expect(saved).toMatchObject({ storage: 'open', frozenDays: 5 });
    expect(core.ageDays(saved, '2026-12-19')).toBe(14);

    const history = screen.getByRole('list', { name: 'History' });
    const lines = within(history)
      .getAllByRole('listitem')
      .map((li) => li.textContent);
    expect(lines).toEqual([
      'Taken out of the freezer, now openSat 19 Dec',
      'Moved to the freezerMon 14 Dec',
      'Added, 250 g in the bagMon 14 Dec',
    ]);
  });

  it('correcting grams and finishing the bag update the page, the list and the plan', async () => {
    const { bag, router } = await openBag();
    const other = await h.commands.addBag({
      roastLevel: 'medium',
      name: 'Other',
      ageChip: 'two_weeks',
    });
    await h.planner.replan('manual');
    const planned = async () =>
      new Set(
        (await h.db.assignments.where('date').aboveOrEqual(todayLocal(START)).toArray()).map(
          (a) => a.bagId,
        ),
      );
    expect(await planned()).toContain(bag.id);

    fireEvent.click(screen.getByRole('button', { name: 'Correct grams' }));
    const sheet = await screen.findByRole('dialog', { name: 'Correct grams' });
    const grams = within(sheet).getByRole('spinbutton', { name: 'Grams left' });
    expect((grams as HTMLInputElement).value).toBe('250');
    fireEvent.change(grams, { target: { value: '30' } });
    fireEvent.blur(grams);
    fireEvent.click(within(sheet).getByRole('button', { name: 'Save grams' }));
    expect(await screen.findByText('30 g left of 250 g · 2 doses left')).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    fireEvent.click(screen.getByRole('button', { name: 'Finish bag' }));
    const confirm = await screen.findByRole('alertdialog', { name: 'Finish Kenya AA?' });
    // Focus starts on the safe choice.
    expect(document.activeElement?.textContent).toBe('Cancel');
    fireEvent.click(within(confirm).getByRole('button', { name: 'Finish bag' }));
    const done = await screen.findByText('Finished on Mon 14 Dec.');
    await waitFor(() => expect(document.activeElement).toBe(done.parentElement));
    expect(screen.queryByRole('region', { name: 'Storage' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Correct grams' })).toBeNull();

    await h.planner.replan('manual');
    const after = await planned();
    expect(after).not.toContain(bag.id);
    expect(after).toContain(other.id);

    await act(() => router.navigate('/stock'));
    fireEvent.click(await screen.findByRole('button', { name: 'Finished (1)' }));
    expect(
      within(screen.getByRole('list', { name: 'Finished' })).getByRole('link', {
        name: /Kenya AA/,
      }),
    ).toBeTruthy();
    expect(
      within(screen.getByRole('list', { name: 'In rotation and resting' })).queryByRole('link', {
        name: /Kenya AA/,
      }),
    ).toBeNull();
  });

  it('deletes a coffee added by mistake, after saying what goes with it', async () => {
    const { bag } = await openBag();
    await h.commands.logBrewed('2026-12-14', 0, bag.id);
    fireEvent.click(await screen.findByRole('button', { name: 'Delete coffee' }));
    const confirm = await screen.findByRole('alertdialog', { name: 'Delete Kenya AA?' });
    expect(document.activeElement?.textContent).toBe('Cancel');
    await waitFor(() => expect(confirm.textContent).toContain('and the 1 brew you logged from it'));
    expect(confirm.textContent).toContain('It cannot be undone.');
    expect(confirm.textContent).toContain('finish the bag instead');
    fireEvent.click(within(confirm).getByRole('button', { name: 'Delete coffee' }));
    await screen.findByRole('heading', { level: 1, name: 'Beans' });
    expect(await screen.findByText('Kenya AA deleted.')).toBeTruthy();
    expect(await h.db.bags.get(bag.id)).toBeUndefined();
  });

  it('cancelling the finish dialog changes nothing', async () => {
    const { bag } = await openBag();
    fireEvent.click(screen.getByRole('button', { name: 'Finish bag' }));
    const confirm = await screen.findByRole('alertdialog');
    fireEvent.click(within(confirm).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect((await h.db.bags.get(bag.id))!.status).toBe('in_rotation');
  });

  it('saves text fields when you leave them, and refuses an empty name', async () => {
    const { bag } = await openBag();
    const details = section('Details');
    const name = within(details).getByLabelText('Name');
    fireEvent.change(name, { target: { value: '   ' } });
    fireEvent.blur(name);
    expect(await within(details).findByText('Give the coffee a name.')).toBeTruthy();
    expect((await h.db.bags.get(bag.id))!.name).toBe('Kenya AA');

    fireEvent.change(name, { target: { value: 'Kenya Kiambu ' } });
    fireEvent.keyDown(name, { key: 'Enter' });
    expect(await screen.findByRole('heading', { level: 1, name: 'Kenya Kiambu' })).toBeTruthy();

    const roaster = within(details).getByLabelText('Roaster');
    fireEvent.change(roaster, { target: { value: 'Subko' } });
    fireEvent.blur(roaster);
    const origin = within(details).getByLabelText('Origin');
    fireEvent.change(origin, { target: { value: 'Kenya' } });
    fireEvent.blur(origin);
    const process = within(details).getByLabelText('Process');
    fireEvent.change(process, { target: { value: 'Natural' } });
    fireEvent.blur(process);
    const link = within(details).getByLabelText("Link to the coffee's page");
    fireEvent.change(link, { target: { value: 'nope' } });
    fireEvent.blur(link);
    expect(await within(details).findByText('Start the link with https://')).toBeTruthy();
    fireEvent.change(link, { target: { value: 'https://subko.coffee/kenya' } });
    fireEvent.blur(link);
    await waitFor(async () =>
      expect(await h.db.bags.get(bag.id)).toMatchObject({
        name: 'Kenya Kiambu',
        roaster: 'Subko',
        origin: 'Kenya',
        process: 'Natural',
        sourceUrl: 'https://subko.coffee/kenya',
      }),
    );

    // Clearing an optional field removes it (once the screen has the saved value).
    await new Promise((r) => setTimeout(r, 50));
    fireEvent.change(within(details).getByLabelText('Process'), { target: { value: '' } });
    fireEvent.blur(within(details).getByLabelText('Process'));
    await waitFor(async () => expect((await h.db.bags.get(bag.id))!.process).toBeUndefined());
  });

  it('edits roast level, roast date, age, grams, dose and methods', async () => {
    const { bag } = await openBag();
    const details = section('Details');
    fireEvent.click(within(details).getByRole('radio', { name: 'Light' }));
    fireEvent.click(within(details).getByRole('radio', { name: 'Older' }));
    await waitFor(async () =>
      expect(await h.db.bags.get(bag.id)).toMatchObject({ roastLevel: 'light', ageChip: 'older' }),
    );

    const date = within(details).getByLabelText('Roast date');
    expect(date.getAttribute('max')).toBe('2026-12-14');
    fireEvent.change(date, { target: { value: addDays('2026-12-14', -10) } });
    await waitFor(async () => expect((await h.db.bags.get(bag.id))!.roastDate).toBe('2026-12-04'));
    // With an exact date the rough age is not asked.
    await waitFor(() =>
      expect(
        within(details).queryByRole('radiogroup', { name: 'How long ago was it roasted?' }),
      ).toBeNull(),
    );

    const dose = within(details).getByRole('spinbutton', { name: 'Dose' });
    fireEvent.keyDown(dose, { key: 'ArrowUp' });
    const total = within(details).getByRole('spinbutton', { name: 'Grams in the bag' });
    fireEvent.change(total, { target: { value: '340' } });
    fireEvent.blur(total);
    await waitFor(async () =>
      expect(await h.db.bags.get(bag.id)).toMatchObject({ doseGrams: 15.5, gramsTotal: 340 }),
    );

    const boxes = within(details).getAllByRole('checkbox');
    expect(boxes.every((b) => (b as HTMLInputElement).checked)).toBe(true);
    fireEvent.click(within(details).getByRole('checkbox', { name: /AeroPress/ }));
    const pourOver = (await h.db.methods.toArray()).find((m) => m.name === 'Pour-over')!;
    await waitFor(async () =>
      expect((await h.db.bags.get(bag.id))!.methodIds).toEqual([pourOver.id]),
    );
    // The last ticked method cannot be unticked.
    const po = within(details).getByRole('checkbox', { name: /Pour-over/ });
    // Wait until the screen shows the saved list (AeroPress off), not only Pour-over on:
    // Pour-over is also ticked while the old "all methods" list is still on screen.
    const aero = within(details).getByRole('checkbox', { name: /AeroPress/ });
    await waitFor(() => expect((aero as HTMLInputElement).checked).toBe(false));
    expect((po as HTMLInputElement).checked).toBe(true);
    fireEvent.click(po);
    await new Promise((r) => setTimeout(r, 20));
    expect((await h.db.bags.get(bag.id))!.methodIds).toEqual([pourOver.id]);
    // Ticking AeroPress again stores "all methods" as an empty list.
    fireEvent.click(within(details).getByRole('checkbox', { name: /AeroPress/ }));
    await waitFor(async () => expect((await h.db.bags.get(bag.id))!.methodIds).toEqual([]));
  });

  it('edits the freshness curve and resets it to the default for the roast level', async () => {
    const { bag } = await openBag();
    const fresh = section('Freshness');
    const reset = within(fresh).getByRole('button', { name: 'Reset to default' });
    expect((reset as HTMLButtonElement).disabled).toBe(true);
    const rest = within(fresh).getByRole('spinbutton', { name: 'Rest days' });
    fireEvent.keyDown(rest, { key: 'ArrowUp' });
    const def = core.defaultCurve();
    await waitFor(async () =>
      expect((await h.db.bags.get(bag.id))!.freshness.restDays).toBe(def.restDays + 1),
    );
    await waitFor(() => expect((reset as HTMLButtonElement).disabled).toBe(false));
    expect(
      within(fresh)
        .getByRole('spinbutton', { name: 'Best until day' })
        .getAttribute('aria-valuemin'),
    ).toBe(String(def.restDays + 1));
    fireEvent.click(reset);
    await waitFor(async () => expect((await h.db.bags.get(bag.id))!.freshness).toEqual(def));
  });

  it('describes brews, undos, swaps, ratings and corrections in plain words, newest first', async () => {
    const methods = await h.db.methods.toArray();
    expect(methods.length).toBeGreaterThan(0);
    const other = await h.commands.addBag({
      roastLevel: 'medium',
      name: 'Other',
      ageChip: 'two_weeks',
    });
    const { bag } = await openBag();
    await h.planner.replan('manual');
    const brew = await h.commands.logBrewed('2026-12-14', 0, bag.id);
    await h.commands.undoBrewed(brew.id);
    await h.commands.rate(bag.id, '2026-12-14', 'up');
    await h.commands.correctGrams(bag.id, 100);
    const slot0 = (await h.db.assignments.where('date').equals('2026-12-15').first())!;
    const chosen = slot0.bagId === bag.id ? other.id : bag.id;
    await h.commands.swap('2026-12-15', 0, chosen, 'mood');

    const history = await screen.findByRole('list', { name: 'History' });
    // The brew also opens the bag and the undo seals it again; those lines share a time with
    // the brew and the undo, so they are checked apart from the order.
    const lines = () =>
      within(history)
        .getAllByRole('listitem')
        .map((li) => li.firstChild?.textContent ?? '');
    const storage = (line: string) => /^(Opened|Marked as sealed)/.test(line);
    await waitFor(() => expect(lines().filter(storage)).toHaveLength(2));
    await waitFor(() =>
      expect(lines().filter((line) => !storage(line))).toEqual([
        chosen === bag.id
          ? 'Picked instead of Other, because you felt like itTue 15 Dec'
          : 'Swapped for Other, because you felt like itTue 15 Dec',
        'Grams left set to 100 gMon 14 Dec',
        'Thumbs upMon 14 Dec',
        'A brew was undoneMon 14 Dec',
        'Brewed 15 gMon 14 Dec',
        'Added, 250 g in the bagMon 14 Dec',
      ]),
    );
  });

  it('shows the stale warning and a calm banner when a change does not save', async () => {
    const { bag } = await openBag();
    // addBag starts a replan that writes planMeta when it ends. Wait for it (runs go one
    // at a time), or it can land after the put below and wipe the test's warning.
    await h.planner.replan('manual');
    await h.db.planMeta.put({
      id: 'latest',
      warnings: [{ type: 'will_go_stale', bagId: bag.id, dosesWasted: 1 }],
      score: 0,
      generatedAt: '2026-12-14T07:30:00.000+00:00',
    });
    expect(
      await screen.findByText('About 1 dose may pass its best before you get to it.'),
    ).toBeTruthy();

    h.deps.setStorage = () => Promise.reject(new Error('nope'));
    cleanup();
    renderStock(h, `/stock/${bag.id}`);
    await screen.findByRole('heading', { level: 1, name: 'Kenya AA' });
    fireEvent.click(within(section('Storage')).getByRole('radio', { name: 'Open' }));
    expect(await screen.findByText('That change was not saved. Please try again.')).toBeTruthy();
  });
});

describe('where it was grown', () => {
  it('saves the region at once, then offers estate and crop', async () => {
    const bag = await h.commands.addBag({ name: 'Mystery bag' });
    renderStock(h, `/stock/${bag.id}`);
    const region = await screen.findByLabelText<HTMLSelectElement>('Where it was grown');
    expect(screen.queryByLabelText('Estate')).toBeNull();
    fireEvent.change(region, { target: { value: 'coorg' } });
    const estate = await screen.findByLabelText<HTMLInputElement>('Estate');
    fireEvent.change(estate, { target: { value: 'Elkhill' } });
    fireEvent.blur(estate);
    fireEvent.click(screen.getByRole('radio', { name: '2024/25' }));
    await waitFor(async () =>
      expect(await h.db.bags.get(bag.id)).toMatchObject({
        region: 'coorg',
        estate: 'Elkhill',
        harvestYear: 2024,
      }),
    );
    const crop = screen.getByRole('radiogroup', { name: 'Crop' });
    await waitFor(() =>
      expect(within(crop).getByRole('radio', { name: '2024/25' }).ariaChecked).toBe('true'),
    );
    fireEvent.click(within(crop).getByRole('radio', { name: 'Not sure' }));
    await waitFor(async () =>
      expect(await h.db.bags.get(bag.id)).not.toHaveProperty('harvestYear'),
    );
    fireEvent.change(region, { target: { value: 'elsewhere' } });
    await waitFor(() => expect(screen.queryByLabelText('Estate')).toBeNull());
  });
});
