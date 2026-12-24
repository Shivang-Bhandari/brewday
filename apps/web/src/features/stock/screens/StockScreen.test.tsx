import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { core } from '../../../core';
import { makeHarness, renderStock, type Harness } from '../testing/harness';

let h: Harness;

beforeEach(() => {
  h = makeHarness();
});

afterEach(async () => {
  cleanup();
  await h.db.delete();
});

function group(name: string) {
  return screen.getByRole('list', { name });
}

describe('Beans list', () => {
  it('shows a loading state, then an empty state with Add a coffee when there are no bags', async () => {
    renderStock(h);
    expect(screen.getByRole('heading', { level: 1, name: 'Beans' })).toBeTruthy();
    expect(screen.getByRole('status').textContent).toContain('Loading your coffees');
    expect(await screen.findByText('No coffees yet. Add the bags you have at home.')).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'Add a coffee' })).toHaveLength(2);
  });

  it('adds a coffee with only a name and an age chip; it joins the rotation with the default curve', async () => {
    renderStock(h);
    await screen.findByText(/No coffees yet/);
    fireEvent.click(screen.getAllByRole('button', { name: 'Add a coffee' })[0]!);

    const sheet = await screen.findByRole('dialog', { name: 'Add a coffee' });
    fireEvent.change(within(sheet).getByLabelText(/^Name/), { target: { value: '  Kenya AA ' } });
    fireEvent.click(within(sheet).getByRole('button', { name: 'Pick a rough age instead' }));
    // Radix radio items select on keyboard focus / pointer; a click selects in jsdom.
    fireEvent.click(within(sheet).getByRole('radio', { name: 'Two weeks' }));
    fireEvent.click(within(sheet).getByRole('button', { name: 'Save coffee' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    const list = await screen.findByRole('list', { name: 'In rotation and resting' });
    const link = within(list).getByRole('link', { name: /Kenya AA/ });
    expect(link.textContent).toContain('Sealed');
    // 250 g at the default 15 g dose.
    await waitFor(() => expect(link.textContent).toContain('16 doses left'));
    expect(link.textContent).toContain('In its best days');
    // The first coffee has nothing to be ranked against.
    expect(await screen.findByText('Kenya AA added.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Rank it' })).toBeNull();

    const [bag] = await h.db.bags.toArray();
    expect(bag).toMatchObject({
      name: 'Kenya AA',
      ageChip: 'two_weeks',
      status: 'in_rotation',
      storage: 'sealed',
      gramsTotal: 250,
      methodIds: [],
      roastLevel: 'light',
      freshness: core.defaultCurve('light'),
    });
    expect(bag!.roaster).toBeUndefined();
  });

  it('shows roast level with light picked, and saves another level when one is picked', async () => {
    renderStock(h);
    await screen.findByText(/No coffees yet/);
    fireEvent.click(screen.getAllByRole('button', { name: 'Add a coffee' })[0]!);
    const sheet = await screen.findByRole('dialog', { name: 'Add a coffee' });
    const roast = within(sheet).getByRole('radiogroup', { name: 'Roast level' });
    expect(within(roast).getByRole('radio', { name: 'Light' }).getAttribute('aria-checked')).toBe(
      'true',
    );
    fireEvent.change(within(sheet).getByLabelText(/^Name/), {
      target: { value: 'Mysore Nuggets' },
    });
    fireEvent.click(within(roast).getByRole('radio', { name: 'Dark' }));
    fireEvent.click(within(sheet).getByRole('button', { name: 'Save coffee' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(async () => expect(await h.db.bags.count()).toBe(1));
    const [bag] = await h.db.bags.toArray();
    expect(bag).toMatchObject({ roastLevel: 'dark', freshness: core.defaultCurve('dark') });
  });

  it('fills in the region and estate from the name, shows them, and saves them', async () => {
    renderStock(h);
    await screen.findByText(/No coffees yet/);
    fireEvent.click(screen.getAllByRole('button', { name: 'Add a coffee' })[0]!);
    const sheet = await screen.findByRole('dialog', { name: 'Add a coffee' });
    const region = await within(sheet).findByLabelText<HTMLSelectElement>('Where it was grown');
    expect(region.value).toBe('');
    expect(within(sheet).queryByLabelText('Estate')).toBeNull();

    fireEvent.change(within(sheet).getByLabelText(/^Name/), {
      target: { value: 'Attikan Estate' },
    });
    expect(region.value).toBe('biligiris');
    expect(within(sheet).getByText(/Filled in from the coffee's name/)).toBeTruthy();
    expect(within(sheet).getByLabelText<HTMLInputElement>('Estate').value).toBe('Attikan');
    const crop = within(sheet).getByRole('radiogroup', { name: 'Crop' });
    expect(within(crop).getByRole('radio', { name: 'Not sure' }).ariaChecked).toBe('true');
    fireEvent.click(within(crop).getByRole('radio', { name: '2025/26' }));
    fireEvent.click(within(sheet).getByRole('button', { name: 'Save coffee' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(async () =>
      expect((await h.db.bags.toArray())[0]).toMatchObject({
        name: 'Attikan Estate',
        region: 'biligiris',
        estate: 'Attikan',
        harvestYear: 2025,
      }),
    );
  });

  it("keeps the person's own region over the name's, including Not set", async () => {
    renderStock(h);
    await screen.findByText(/No coffees yet/);
    fireEvent.click(screen.getAllByRole('button', { name: 'Add a coffee' })[0]!);
    const sheet = await screen.findByRole('dialog', { name: 'Add a coffee' });
    const region = await within(sheet).findByLabelText<HTMLSelectElement>('Where it was grown');
    fireEvent.change(within(sheet).getByLabelText(/^Name/), { target: { value: 'Riverdale' } });
    expect(region.value).toBe('sheveroys');
    fireEvent.change(region, { target: { value: 'coorg' } });
    expect(within(sheet).queryByText(/Filled in from the coffee's name/)).toBeNull();
    // Riverdale was the Sheveroys guess, so it does not follow to Coorg.
    expect(within(sheet).getByLabelText<HTMLInputElement>('Estate').value).toBe('');
    fireEvent.change(region, { target: { value: '' } });
    fireEvent.click(within(sheet).getByRole('button', { name: 'Save coffee' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(async () => expect(await h.db.bags.count()).toBe(1));
    const [bag] = await h.db.bags.toArray();
    expect(bag).not.toHaveProperty('region');
    expect(bag).not.toHaveProperty('estate');
  });

  it('links to the Kaapi passport with the number of regions brewed', async () => {
    const bag = await h.commands.addBag({ name: 'Attikan' });
    await h.commands.updateBag(bag.id, { region: 'biligiris' });
    await h.commands.logBrewed('2026-12-14', 0, bag.id);
    renderStock(h);
    const link = await screen.findByRole('link', { name: /Kaapi passport/ });
    expect(link.getAttribute('href')).toBe('/passport');
    expect(link.textContent).toContain('1 of 14 Indian regions brewed');
  });

  it('refuses to save without a name, says why and moves focus to the name', async () => {
    renderStock(h);
    await screen.findByText(/No coffees yet/);
    fireEvent.click(screen.getAllByRole('button', { name: 'Add a coffee' })[0]!);
    const sheet = await screen.findByRole('dialog', { name: 'Add a coffee' });
    fireEvent.click(within(sheet).getByRole('button', { name: 'Save coffee' }));
    const name = within(sheet).getByLabelText(/^Name/);
    expect(await within(sheet).findByText('Give the coffee a name.')).toBeTruthy();
    expect(name.getAttribute('aria-invalid')).toBe('true');
    expect(document.activeElement).toBe(name);
    expect(await h.db.bags.count()).toBe(0);
  });

  it('saves the optional fields, an exact roast date, storage, grams and methods', async () => {
    renderStock(h);
    await screen.findByText(/No coffees yet/);
    fireEvent.click(screen.getAllByRole('button', { name: 'Add a coffee' })[0]!);
    const sheet = await screen.findByRole('dialog', { name: 'Add a coffee' });

    fireEvent.change(within(sheet).getByLabelText(/^Name/), { target: { value: 'Old Estate' } });
    fireEvent.change(within(sheet).getByLabelText('Roaster'), { target: { value: 'Blue Tokai' } });

    // The calendar comes first (owner, 12 Dec 2026); the rough age is one tap away.
    const toggle = within(sheet).getByRole('button', { name: 'Pick a rough age instead' });
    fireEvent.click(toggle);
    expect(toggle.textContent).toBe('Use the exact roast date');
    fireEvent.click(toggle);
    const date = within(sheet).getByLabelText('Roast date');
    expect(date.getAttribute('max')).toBe('2026-12-14');
    fireEvent.change(date, { target: { value: '2026-12-12' } });

    fireEvent.click(within(sheet).getByRole('radio', { name: 'Frozen' }));
    const grams = within(sheet).getByRole('spinbutton', { name: 'Grams in the bag' });
    fireEvent.change(grams, { target: { value: '500' } });
    fireEvent.blur(grams);
    fireEvent.click(within(sheet).getByRole('checkbox', { name: /AeroPress/ }));

    fireEvent.click(within(sheet).getByRole('button', { name: 'Add origin, process or a link' }));
    const origin = within(sheet).getByLabelText('Origin');
    await waitFor(() => expect(document.activeElement).toBe(origin));
    fireEvent.change(origin, { target: { value: 'Chikmagalur' } });
    fireEvent.change(within(sheet).getByLabelText('Process'), { target: { value: 'Washed' } });
    const link = within(sheet).getByLabelText("Link to the coffee's page");
    fireEvent.change(link, { target: { value: 'not a link' } });
    fireEvent.click(within(sheet).getByRole('button', { name: 'Save coffee' }));
    expect(await within(sheet).findByText('Start the link with https://')).toBeTruthy();
    expect(document.activeElement).toBe(link);

    fireEvent.change(link, { target: { value: 'https://example.com/old-estate' } });
    fireEvent.click(within(sheet).getByRole('button', { name: 'Save coffee' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    const frozen = await screen.findByRole('list', { name: 'Frozen' });
    expect(within(frozen).getByRole('link', { name: /Old Estate/ }).textContent).toContain(
      'Blue Tokai · Frozen',
    );
    const methods = await h.db.methods.toArray();
    const pourOver = methods.find((m) => m.name === 'Pour-over')!;
    await waitFor(async () =>
      expect(await h.db.bags.toArray()).toMatchObject([
        {
          name: 'Old Estate',
          roaster: 'Blue Tokai',
          roastDate: '2026-12-12',
          storage: 'frozen',
          gramsTotal: 500,
          methodIds: [pourOver.id],
          origin: 'Chikmagalur',
          process: 'Washed',
          sourceUrl: 'https://example.com/old-estate',
          status: 'resting',
        },
      ]),
    );
  });

  it('asks for at least one method', async () => {
    renderStock(h);
    await screen.findByText(/No coffees yet/);
    fireEvent.click(screen.getAllByRole('button', { name: 'Add a coffee' })[0]!);
    const sheet = await screen.findByRole('dialog', { name: 'Add a coffee' });
    fireEvent.change(within(sheet).getByLabelText(/^Name/), { target: { value: 'X' } });
    for (const box of within(sheet).getAllByRole('checkbox')) fireEvent.click(box);
    fireEvent.click(within(sheet).getByRole('button', { name: 'Save coffee' }));
    expect(await within(sheet).findByText('Tick at least one method.')).toBeTruthy();
    expect(await h.db.bags.count()).toBe(0);
  });

  it('keeps the sheet open with a calm banner when the save fails', async () => {
    h.deps.addBag = () => Promise.reject(new Error('disk full'));
    renderStock(h);
    await screen.findByText(/No coffees yet/);
    fireEvent.click(screen.getAllByRole('button', { name: 'Add a coffee' })[0]!);
    const sheet = await screen.findByRole('dialog', { name: 'Add a coffee' });
    fireEvent.change(within(sheet).getByLabelText(/^Name/), { target: { value: 'X' } });
    fireEvent.click(within(sheet).getByRole('button', { name: 'Save coffee' }));
    expect(await within(sheet).findByText(/The coffee was not saved/)).toBeTruthy();
    expect((within(sheet).getByLabelText(/^Name/) as HTMLInputElement).value).toBe('X');
  });

  it('keeps an unfinished coffee when the sheet closes, and can start again', async () => {
    renderStock(h);
    await screen.findByText(/No coffees yet/);
    const open = () => fireEvent.click(screen.getAllByRole('button', { name: 'Add a coffee' })[0]!);
    const nameIn = (el: HTMLElement) => within(el).getByLabelText(/^Name/) as HTMLInputElement;
    open();
    let sheet = await screen.findByRole('dialog', { name: 'Add a coffee' });
    expect(within(sheet).queryByRole('button', { name: 'Start again' })).toBeNull();
    fireEvent.change(nameIn(sheet), { target: { value: 'Draft' } });
    fireEvent.keyDown(sheet, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    open();
    sheet = await screen.findByRole('dialog', { name: 'Add a coffee' });
    expect(nameIn(sheet).value).toBe('Draft');
    expect(within(sheet).getByText(/you had not saved yet/)).toBeTruthy();
    fireEvent.click(within(sheet).getByRole('button', { name: 'Start again' }));
    expect(nameIn(sheet).value).toBe('');
    expect(document.activeElement).toBe(nameIn(sheet));
    expect(within(sheet).queryByRole('button', { name: 'Start again' })).toBeNull();

    // Closed with nothing in it: no note next time.
    fireEvent.keyDown(sheet, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    open();
    sheet = await screen.findByRole('dialog', { name: 'Add a coffee' });
    expect(within(sheet).queryByText(/you had not saved yet/)).toBeNull();
    expect(await h.db.bags.count()).toBe(0);
  });

  it('says a new coffee is ranked last and links to the ranking when there are others', async () => {
    await h.commands.addBag({ name: 'Kenya AA', ageChip: 'two_weeks' });
    const { router } = renderStock(h);
    await screen.findByRole('link', { name: /Kenya AA/ });
    fireEvent.click(screen.getByRole('button', { name: 'Add a coffee' }));
    const sheet = await screen.findByRole('dialog', { name: 'Add a coffee' });
    fireEvent.change(within(sheet).getByLabelText(/^Name/), { target: { value: 'New Crop' } });
    fireEvent.click(within(sheet).getByRole('button', { name: 'Save coffee' }));
    expect(await screen.findByText('New Crop added, ranked last.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Rank it' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/plan'));
    expect(router.state.location.hash).toBe('#rank');
  });

  it('groups bags: rotation, frozen, and finished collapsed with the finish date', async () => {
    const a = await h.commands.addBag({
      roastLevel: 'medium',
      name: 'Alpha',
      roaster: 'R1',
      ageChip: 'two_weeks',
    });
    await h.commands.addBag({ roastLevel: 'medium', name: 'Bravo', ageChip: 'this_week' });
    await h.commands.addBag({
      roastLevel: 'medium',
      name: 'Cold One',
      storage: 'frozen',
      ageChip: 'two_weeks',
    });
    const d = await h.commands.addBag({ roastLevel: 'medium', name: 'Done', ageChip: 'older' });
    await h.commands.finishBag(d.id);

    renderStock(h);
    const rotation = await screen.findByRole('list', { name: 'In rotation and resting' });
    const names = within(rotation)
      .getAllByRole('link')
      .map((l) => l.querySelector('.text-body')?.textContent);
    expect(names).toEqual(['Alpha', 'Bravo']);
    expect(within(rotation).getByRole('link', { name: /Alpha/ }).getAttribute('href')).toBe(
      `/stock/${a.id}`,
    );
    expect(within(group('Frozen')).getByRole('link', { name: /Cold One/ })).toBeTruthy();

    const toggle = screen.getByRole('button', { name: 'Finished (1)' });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('list', { name: 'Finished' })).toBeNull();
    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    const finished = screen.getByRole('list', { name: 'Finished' });
    expect(within(finished).getByRole('link', { name: /Done/ }).textContent).toContain(
      'Finished Mon 14 Dec',
    );
  });

  it('shows a stale warning on the bag the latest plan says will go stale', async () => {
    const bag = await h.commands.addBag({
      roastLevel: 'medium',
      name: 'Big Bag',
      ageChip: 'two_weeks',
    });
    await h.planner.replan('manual');
    await h.db.planMeta.put({
      id: 'latest',
      warnings: [{ type: 'will_go_stale', bagId: bag.id, dosesWasted: 3 }],
      score: 0,
      generatedAt: '2026-12-14T07:30:00.000+00:00',
    });
    renderStock(h);
    const row = await screen.findByRole('link', { name: /Big Bag/ });
    expect(row.textContent).toContain(
      'Warning: About 3 doses may pass their best before you get to them.',
    );
  });

  it('shows the lookup row only when the phase 2 flag is on', async () => {
    const { AddBagSheet } = await import('../components/AddBagSheet');
    const { render } = await import('@testing-library/react');
    const { StockDepsContext } = await import('../hooks/stockDeps');
    const ui = (lookupEnabled?: boolean) => (
      <StockDepsContext.Provider value={h.deps}>
        <AddBagSheet
          open
          onOpenChange={() => {}}
          onAdded={() => {}}
          lookupEnabled={lookupEnabled}
        />
      </StockDepsContext.Provider>
    );
    const { rerender } = render(ui());
    await screen.findByLabelText(/^Name/);
    expect(screen.queryByRole('button', { name: 'Fill details from the web' })).toBeNull();
    rerender(ui(true));
    const row = screen.getByRole('button', { name: 'Fill details from the web' });
    expect((row as HTMLButtonElement).disabled).toBe(true);
  });
});
