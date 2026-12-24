import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { COFFEE_REGIONS } from '../../../core';
import { makeHarness, renderPassport, type Harness } from '../testing/harness';

let h: Harness;

beforeEach(() => {
  h = makeHarness();
});

afterEach(async () => {
  cleanup();
  await h.db.delete();
});

/** Attikan on a very heavy day, Riverdale on a light one, and a Coorg bag not brewed yet. */
async function seed() {
  const attikan = await h.commands.addBag({ name: 'Attikan Estate' });
  await h.commands.updateBag(attikan.id, {
    region: 'biligiris',
    estate: 'Attikan',
    harvestYear: 2025,
  });
  const riverdale = await h.commands.addBag({ name: 'Riverdale Natural' });
  await h.commands.updateBag(riverdale.id, { region: 'sheveroys', estate: 'Riverdale' });
  const coorg = await h.commands.addBag({ name: 'Mooleh Manay' });
  await h.commands.updateBag(coorg.id, { region: 'coorg' });
  await h.commands.setDayPlan('2026-12-10', { busyness: 5, important: true });
  await h.commands.setDayPlan('2026-12-11', { busyness: 1 });
  await h.commands.logBrewed('2026-12-10', 0, attikan.id);
  await h.commands.logBrewed('2026-12-11', 0, riverdale.id);
  return { attikan, riverdale, coorg };
}

function pins(container: HTMLElement) {
  const all = [...container.querySelectorAll('[data-region]')];
  return {
    all: all.map((el) => el.getAttribute('data-region')).sort(),
    stamped: all
      .filter((el) => el.getAttribute('data-stamped') === 'true')
      .map((el) => el.getAttribute('data-region'))
      .sort(),
  };
}

describe('Kaapi passport', () => {
  it('starts empty and lists every region to brew', async () => {
    const { container } = renderPassport(h, '/passport?show=mine');
    expect(await screen.findByText('0 of 14 regions brewed.')).toBeTruthy();
    expect(screen.getByText(/No stamps yet/)).toBeTruthy();
    const list = screen.getByRole('list', { name: 'Still to brew' });
    expect(within(list).getAllByRole('link')).toHaveLength(14);
    expect(pins(container)).toEqual({ all: COFFEE_REGIONS.map((r) => r.id).sort(), stamped: [] });
  });

  it('stamps brewed regions with crop, first day and cups, and not bags only on the shelf', async () => {
    await seed();
    const { container } = renderPassport(h);
    expect(await screen.findByText('2 of 14 regions brewed.')).toBeTruthy();
    const stamps = screen.getByRole('region', { name: 'Your stamps' });
    const links = within(stamps).getAllByRole('link');
    expect(links.map((l) => l.getAttribute('href'))).toEqual([
      '/passport/biligiris',
      '/passport/sheveroys',
    ]);
    expect(links[0]!.textContent).toBe('BiligirisCrop 2025/26First cup 10 Dec 20261 cup');
    expect(links[1]!.textContent).toContain('Crop year not noted');
    expect(pins(container).stamped).toEqual(['biligiris', 'sheveroys']);
    const left = screen.getByRole('list', { name: 'Still to brew' });
    expect(within(left).getByRole('link', { name: /Coorg/ }).textContent).toContain(
      'Mooleh Manay is on your shelf. Brew it for the stamp.',
    );
  });

  it('shows only hard days, hardest first, when asked', async () => {
    const { riverdale } = await seed();
    await h.commands.setDayPlan('2026-12-12', { busyness: 4 });
    await h.commands.logBrewed('2026-12-12', 0, riverdale.id);
    const { container } = renderPassport(h);
    fireEvent.click(await screen.findByRole('radio', { name: 'Hard days' }));
    expect(await screen.findByText('2 of 14 regions brewed on hard days.')).toBeTruthy();
    expect(pins(container).stamped).toEqual(['biligiris', 'sheveroys']);
    const rows = within(screen.getByRole('list', { name: 'Your hardest days' })).getAllByRole(
      'link',
    );
    expect(rows.map((r) => r.textContent)).toEqual([
      'Attikan EstateThu 10 Dec · Busyness 5 of 5, important day',
      'Riverdale NaturalSat 12 Dec · Busyness 4 of 5',
    ]);
    const stamps = screen.getByRole('region', { name: 'Your stamps' });
    expect(within(stamps).getAllByRole('link')[1]!.textContent).toContain('1 cup on hard days');
  });

  it('takes the stamp back when the only brew is undone', async () => {
    const bag = await h.commands.addBag({ name: 'Araku' });
    await h.commands.updateBag(bag.id, { region: 'araku' });
    const brew = await h.commands.logBrewed('2026-12-14', 0, bag.id);
    renderPassport(h, '/passport?show=mine');
    await screen.findByText('1 of 14 regions brewed.');
    await act(() => h.commands.undoBrewed(brew.id));
    expect(await screen.findByText('0 of 14 regions brewed.')).toBeTruthy();
  });

  it('offers a region for older bags from their name, and saves it only on Yes', async () => {
    const bag = await h.commands.addBag({ name: 'Ratnagiri Estate' });
    const plain = await h.commands.addBag({ name: 'House espresso' });
    const foreign = await h.commands.addBag({ name: 'Kenya AA' });
    await h.commands.updateBag(foreign.id, { region: 'elsewhere' });
    await h.commands.logBrewed('2026-12-14', 0, bag.id);
    renderPassport(h, '/passport?show=mine');
    const section = await screen.findByRole('region', { name: 'Where are these from?' });
    expect(within(section).getByText('Looks like Bababudangiris. Is that right?')).toBeTruthy();
    expect(within(section).queryByText('Kenya AA')).toBeNull();
    expect(
      within(section)
        .getByRole('link', { name: 'Add where House espresso is from' })
        .getAttribute('href'),
    ).toBe(`/stock/${plain.id}`);
    expect((await h.db.bags.get(bag.id))!.region).toBeUndefined();

    fireEvent.click(
      within(section).getByRole('button', { name: 'Yes, Ratnagiri Estate is from Bababudangiris' }),
    );
    expect(await screen.findByText('1 of 14 regions brewed.')).toBeTruthy();
    expect(await h.db.bags.get(bag.id)).toMatchObject({
      region: 'bababudangiris',
      estate: 'Ratnagiri',
    });
    expect(await screen.findByText('Ratnagiri Estate is now under Bababudangiris.')).toBeTruthy();
    expect(document.activeElement?.textContent).toBe('Where are these from?');
  });
});

describe('one region', () => {
  it('shows the stamp, the coffees from there, estates to try and the facts', async () => {
    const { attikan } = await seed();
    renderPassport(h, '/passport/biligiris');
    expect(await screen.findByRole('heading', { level: 1, name: 'Biligiris' })).toBeTruthy();
    const list = await screen.findByRole('list', { name: 'Your coffees from here' });
    const link = within(list).getByRole('link');
    expect(link.getAttribute('href')).toBe(`/stock/${attikan.id}`);
    expect(link.textContent).toContain('Attikan · 2025/26 crop · 1 cup · 1 on hard days');
    expect(screen.queryByRole('region', { name: 'Estates to look for' })).toBeNull();
    expect(screen.getByText('1,500 to 2,000 m')).toBeTruthy();
  });

  it('says so when a region is not stamped, and when there is no such region', async () => {
    const { router } = renderPassport(h, '/passport/coorg?show=mine');
    expect(await screen.findByText(/Not stamped yet. Brew a coffee from here/)).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Estates to look for' }).textContent).toContain(
      'Mooleh Manay',
    );
    await act(() => router.navigate('/passport/atlantis'));
    expect(await screen.findByText('There is no such region in the passport.')).toBeTruthy();
  });
});

describe('sample coffees', () => {
  it('show until there is a real stamp, say so everywhere, and save nothing', async () => {
    await h.commands.addBag({ name: 'Ratnagiri Estate' });
    // What the person entered. (The plan itself is redone in the background after addBag.)
    const saved = async () => [
      await h.db.bags.toArray(),
      await h.db.log.toArray(),
      await h.db.dayPlans.toArray(),
    ];
    const before = await saved();
    const { container, router } = renderPassport(h);
    expect(await screen.findByText('These are sample coffees.')).toBeTruthy();
    expect(screen.getByText('5 of 14 regions brewed in the samples.')).toBeTruthy();
    const stamps = within(screen.getByRole('region', { name: 'Sample stamps' }));
    for (const link of stamps.getAllByRole('link')) expect(link.textContent).toMatch(/^Sample/);
    // Real bags, and buttons that save, stay out of the sample view.
    expect(screen.queryByText('Ratnagiri Estate')).toBeNull();
    expect(screen.queryByRole('button', { name: /^Yes/ })).toBeNull();

    fireEvent.click(screen.getByRole('radio', { name: 'Hard days' }));
    const days = await screen.findByRole('list', { name: 'Hardest sample days' });
    expect(within(days).getAllByRole('listitem')).toHaveLength(3);
    // No row leads to the page of a bag that does not exist.
    expect(container.querySelector('a[href*="sample"]')).toBeNull();

    await act(() => router.navigate('/passport/biligiris'));
    const list = await screen.findByRole('list', { name: 'Sample coffees from here' });
    expect(list.textContent).toContain('Attikan Estate');
    expect(within(list).queryByRole('link')).toBeNull();
    expect(await saved()).toEqual(before);
    expect(await (await h.commands.exportAll()).text()).not.toContain('sample-');
  });

  it('switch to the real passport and back, keep focus, and carry over to a region', async () => {
    const { router } = renderPassport(h);
    const button = await screen.findByRole('button', { name: 'Show my passport' });
    button.focus();
    fireEvent.click(button);
    expect(await screen.findByText('0 of 14 regions brewed.')).toBeTruthy();
    expect(screen.queryByText('These are sample coffees.')).toBeNull();
    expect(document.activeElement).toBe(button);
    expect(button.textContent).toBe('Show sample coffees');

    fireEvent.click(
      within(screen.getByRole('list', { name: 'Still to brew' })).getByRole('link', {
        name: /Biligiris/,
      }),
    );
    expect(await screen.findByText(/Not stamped yet/)).toBeTruthy();
    expect(router.state.location.search).toBe('?show=mine');
    fireEvent.click(screen.getByRole('button', { name: 'Show sample coffees' }));
    expect(await screen.findByRole('list', { name: 'Sample coffees from here' })).toBeTruthy();
  });

  it('give way to the real passport once there is a stamp', async () => {
    await seed();
    renderPassport(h);
    expect(await screen.findByText('2 of 14 regions brewed.')).toBeTruthy();
    expect(screen.queryByText('These are sample coffees.')).toBeNull();
    expect(screen.getByRole('button', { name: 'Show sample coffees' })).toBeTruthy();
  });
});

describe('passport accessibility (jsdom)', () => {
  it('names every control, has one h1, and keeps the map out of the tab order', async () => {
    await seed();
    await h.commands.addBag({ name: 'Ratnagiri' });
    const { container, router } = renderPassport(h);
    await screen.findByText('2 of 14 regions brewed.');
    const check = () => {
      for (const role of ['button', 'link', 'radio'] as const) {
        expect(screen.queryAllByRole(role, { name: '' }), role).toEqual([]);
      }
      expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
      for (const el of container.querySelectorAll('[aria-hidden="true"] a')) {
        expect(el.getAttribute('tabindex')).toBe('-1');
      }
    };
    check();
    // The lists hold a link to every region, so the hidden map loses nothing.
    const reachable = screen
      .getAllByRole('link')
      .map((l) => l.getAttribute('href'))
      .filter((href) => href?.startsWith('/passport/'));
    expect(new Set(reachable).size).toBe(14);
    await act(() => router.navigate('/passport/biligiris'));
    await waitFor(() => screen.getByRole('list', { name: 'Your coffees from here' }));
    check();
  });
});
