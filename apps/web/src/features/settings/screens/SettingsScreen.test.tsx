import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { varietyText } from '../components/VarietySlider';
import { makeHarness, renderSettings, type Harness } from '../testing/harness';

let h: Harness;

beforeEach(() => {
  h = makeHarness();
});

afterEach(async () => {
  cleanup();
  await h.db.delete();
});

const settingsRow = async () => (await h.db.settings.toArray())[0]!;
const region = (name: string) => screen.getByRole('region', { name });

async function ready() {
  renderSettings(h);
  expect(screen.getByRole('heading', { level: 1, name: 'Settings' })).toBeTruthy();
  await screen.findByRole('spinbutton', { name: 'Days to plan' });
}

describe('Settings', () => {
  it('shows the saved values', async () => {
    await ready();
    const plan = region('Planning');
    expect(
      within(plan).getByRole('spinbutton', { name: 'Days to plan' }).getAttribute('aria-valuenow'),
    ).toBe('7');
    expect(within(plan).getByRole('radio', { name: '1 cup' }).getAttribute('aria-checked')).toBe(
      'true',
    );
    // The planner never read this setting, so the screen no longer offers it.
    expect(within(plan).queryByRole('spinbutton', { name: 'Coffees in rotation' })).toBeNull();
    expect(
      within(plan)
        .getByRole('spinbutton', { name: 'Cups before a coffee repeats' })
        .getAttribute('aria-valuenow'),
    ).toBe('1');
    expect(
      within(plan).getByRole('slider', { name: 'Variety' }).getAttribute('aria-valuetext'),
    ).toBe('3 of 10, closer to favourites');
    const brew = region('Brewing');
    expect(
      within(brew)
        .getByRole('spinbutton', { name: 'Usual brew time' })
        .getAttribute('aria-valuetext'),
    ).toBe('10 minutes');
    expect(
      within(brew).getByRole('spinbutton', { name: 'Usual dose' }).getAttribute('aria-valuetext'),
    ).toBe('15 grams');
    expect(within(region('About')).getByText('Version 1.2.3')).toBeTruthy();
  });

  it('changing cups a day to 2 plans two cups a day after re-planning', async () => {
    await h.commands.addBag({ name: 'A', ageChip: 'two_weeks' });
    await h.commands.addBag({ name: 'B', ageChip: 'two_weeks' });
    await ready();
    fireEvent.click(within(region('Planning')).getByRole('radio', { name: '2 cups' }));
    await waitFor(async () => expect((await settingsRow()).cupsPerDay).toBe(2));

    await h.planner.replan('manual');
    const today = await h.db.assignments.where('date').equals('2026-12-14').toArray();
    expect(today.map((a) => a.slot).sort()).toEqual([0, 1]);
  });

  it('saves days to plan, repeat gap, brew time and dose within their limits', async () => {
    await ready();
    const plan = region('Planning');
    const days = within(plan).getByRole('spinbutton', { name: 'Days to plan' });
    expect(days.getAttribute('aria-valuemin')).toBe('3');
    expect(days.getAttribute('aria-valuemax')).toBe('14');
    fireEvent.change(days, { target: { value: '30' } });
    fireEvent.blur(days);
    fireEvent.keyDown(
      within(plan).getByRole('spinbutton', { name: 'Cups before a coffee repeats' }),
      {
        key: 'ArrowUp',
      },
    );
    const brew = region('Brewing');
    fireEvent.keyDown(within(brew).getByRole('spinbutton', { name: 'Usual brew time' }), {
      key: 'ArrowUp',
    });
    fireEvent.keyDown(within(brew).getByRole('spinbutton', { name: 'Usual dose' }), {
      key: 'ArrowUp',
    });
    await waitFor(async () =>
      expect(await settingsRow()).toMatchObject({
        planDays: 14,
        noRepeatGap: 2,
        defaultBrewMinutes: 10.5,
        defaultDoseGrams: 15.5,
      }),
    );
  });

  it('changes the usual method, and makes room for one that takes longer', async () => {
    await h.commands.updateSettings({ defaultBrewMinutes: 3 });
    await ready();
    const group = await within(region('Brewing')).findByRole('radiogroup', {
      name: 'Usual method',
    });
    fireEvent.click(within(group).getByRole('radio', { name: 'Pour-over, 3 minutes 30 seconds' }));
    const pourOver = (await h.db.methods.toArray()).find((m) => m.name === 'Pour-over')!;
    await waitFor(async () =>
      expect(await settingsRow()).toMatchObject({
        defaultMethodId: pourOver.id,
        defaultBrewMinutes: 3.5,
      }),
    );
    // A quicker one leaves the time as it is.
    fireEvent.click(within(group).getByRole('radio', { name: 'AeroPress, 2 minutes 30 seconds' }));
    await waitFor(async () => expect((await settingsRow()).defaultMethodId).not.toBe(pourOver.id));
    expect((await settingsRow()).defaultBrewMinutes).toBe(3.5);
  });

  it('maps the variety slider to 0 to 1', async () => {
    await ready();
    const slider = within(region('Planning')).getByRole('slider', { name: 'Variety' });
    fireEvent.change(slider, { target: { value: '10' } });
    await waitFor(async () => expect((await settingsRow()).varietyWeight).toBe(1));
    expect(slider.getAttribute('aria-valuetext')).toBe('Mix it up');
    fireEvent.change(slider, { target: { value: '0' } });
    await waitFor(async () => expect((await settingsRow()).varietyWeight).toBe(0));
    expect(slider.getAttribute('aria-valuetext')).toBe('Stick with favourites');
    expect(varietyText(0.5)).toBe('5 of 10, in between');
    expect(varietyText(0.8)).toBe('8 of 10, closer to mixing it up');
  });

  it('adds, renames and retimes brew methods', async () => {
    await ready();
    const methods = region('Brew methods');
    const list = await within(methods).findByRole('list', { name: 'Brew methods' });
    expect(
      within(list)
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual(['AeroPress2:30 min2 minutes 30 seconds', 'Pour-over3:30 min3 minutes 30 seconds']);

    fireEvent.click(within(methods).getByRole('button', { name: 'Add a method' }));
    let sheet = await screen.findByRole('dialog', { name: 'Add a method' });
    fireEvent.click(within(sheet).getByRole('button', { name: 'Save method' }));
    const name = within(sheet).getByLabelText(/^Method name/);
    expect(await within(sheet).findByText('Give the method a name.')).toBeTruthy();
    expect(document.activeElement).toBe(name);
    fireEvent.change(name, { target: { value: 'Moka pot' } });
    const minutes = within(sheet).getByRole('spinbutton', { name: 'Hands-on time' });
    fireEvent.change(minutes, { target: { value: '8' } });
    fireEvent.blur(minutes);
    fireEvent.click(within(sheet).getByRole('button', { name: 'Save method' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() =>
      expect(
        within(list)
          .getAllByRole('button')
          .map((b) => b.textContent),
      ).toContain('Moka pot8 min8 minutes'),
    );

    fireEvent.click(within(list).getByRole('button', { name: /Pour-over/ }));
    sheet = await screen.findByRole('dialog', { name: 'Edit Pour-over' });
    const rename = within(sheet).getByLabelText(/^Method name/) as HTMLInputElement;
    expect(rename.value).toBe('Pour-over');
    fireEvent.change(rename, { target: { value: 'V60' } });
    fireEvent.keyDown(within(sheet).getByRole('spinbutton', { name: 'Hands-on time' }), {
      key: 'ArrowDown',
    });
    fireEvent.click(within(sheet).getByRole('button', { name: 'Save method' }));
    await waitFor(() =>
      expect(
        within(list)
          .getAllByRole('button')
          .map((b) => b.textContent),
      ).toEqual([
        'AeroPress2:30 min2 minutes 30 seconds',
        'Moka pot8 min8 minutes',
        'V603 min3 minutes',
      ]),
    );
    expect((await h.db.methods.toArray()).length).toBe(3);
  });

  it('keeps the method sheet open with a banner when saving fails', async () => {
    h.deps.upsertMethod = () => Promise.reject(new Error('nope'));
    await ready();
    // The methods list loads on its own; wait for its button rather than assume it is there.
    fireEvent.click(
      await within(region('Brew methods')).findByRole('button', { name: 'Add a method' }),
    );
    const sheet = await screen.findByRole('dialog', { name: 'Add a method' });
    fireEvent.change(within(sheet).getByLabelText(/^Method name/), {
      target: { value: 'Cold brew' },
    });
    fireEvent.click(within(sheet).getByRole('button', { name: 'Save method' }));
    expect(
      await within(sheet).findByText('The method was not saved. Please try again.'),
    ).toBeTruthy();
  });

  it('exports every table as coffee-export-YYYY-MM-DD.json', async () => {
    await h.commands.addBag({ name: 'A', ageChip: 'two_weeks' });
    await ready();
    const data = region('Your data');
    expect(within(data).getByText(/kept only on this device/)).toBeTruthy();
    fireEvent.click(within(data).getByRole('button', { name: 'Export my data' }));
    expect(await within(data).findByText('Saved coffee-export-2026-12-14.json.')).toBeTruthy();

    expect(h.download).toHaveBeenCalledTimes(1);
    const [blob, fileName] = h.download.mock.calls[0]!;
    expect(fileName).toBe('coffee-export-2026-12-14.json');
    const parsed = JSON.parse(await blob.text()) as {
      format: string;
      version: number;
      tables: Record<string, unknown[]>;
    };
    expect(parsed.format).toBe('coffee-export');
    expect(parsed.version).toBe(1);
    expect(Object.keys(parsed.tables).sort()).toEqual([
      'assignments',
      'bags',
      'dayPlans',
      'log',
      'methods',
      'planMeta',
      'settings',
    ]);
    expect(parsed.tables.bags).toHaveLength(1);
    expect(parsed.tables.methods).toHaveLength(2);
  });

  it('says so when the export fails', async () => {
    h.deps.exportAll = () => Promise.reject(new Error('nope'));
    await ready();
    fireEvent.click(within(region('Your data')).getByRole('button', { name: 'Export my data' }));
    expect(await screen.findByText('The export did not work. Please try again.')).toBeTruthy();
  });

  it('shows whether the browser keeps the data and asks again', async () => {
    await ready();
    const data = region('Your data');
    expect(
      await within(data).findByText(
        'This browser may clear your data if the device runs low on space.',
      ),
    ).toBeTruthy();
    fireEvent.click(within(data).getByRole('button', { name: 'Ask to keep my data' }));
    expect(
      await within(data).findByText('This browser has agreed to keep your data.'),
    ).toBeTruthy();
    expect(h.deps.requestPersistentStorage).toHaveBeenCalledTimes(1);
    expect(within(data).queryByRole('button', { name: 'Ask to keep my data' })).toBeNull();
  });

  it('says when the browser refuses or cannot say', async () => {
    h.deps.checkPersisted = vi.fn(async () => undefined);
    h.deps.requestPersistentStorage = vi.fn(async () => false);
    await ready();
    const data = region('Your data');
    expect(
      await within(data).findByText('This browser does not say whether it will keep your data.'),
    ).toBeTruthy();
    fireEvent.click(within(data).getByRole('button', { name: 'Ask to keep my data' }));
    expect(await within(data).findByText(/It did not agree this time/)).toBeTruthy();
  });

  it('shows a calm banner when a setting does not save, and a missing version plainly', async () => {
    h.deps.updateSettings = () => Promise.reject(new Error('nope'));
    h.deps.appVersion = undefined;
    await ready();
    fireEvent.click(within(region('Planning')).getByRole('radio', { name: '3 cups' }));
    expect(await screen.findByText('That change was not saved. Please try again.')).toBeTruthy();
    expect(within(region('About')).getByText('This build has no version number.')).toBeTruthy();
  });
});
