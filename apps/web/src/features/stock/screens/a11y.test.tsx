/*
 * jsdom accessibility checks (axe cannot run here): every control has an accessible name,
 * each screen has one h1, and no id reference points at nothing. Runs on each state.
 */
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { makeHarness, renderStock, type Harness } from '../testing/harness';

const ROLES = [
  'button',
  'link',
  'textbox',
  'spinbutton',
  'radio',
  'checkbox',
  'slider',
  'switch',
] as const;

function expectAccessible(root: ParentNode = document.body) {
  for (const role of ROLES) {
    expect(screen.queryAllByRole(role, { name: '' }), `unnamed ${role}`).toEqual([]);
  }
  // With a sheet open, the screen behind it is hidden from screen readers.
  if (!screen.queryByRole('dialog')) {
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
  }
  for (const attr of ['aria-labelledby', 'aria-describedby', 'aria-controls', 'for']) {
    for (const el of root.querySelectorAll(`[${attr}]`)) {
      for (const id of el.getAttribute(attr)!.split(/\s+/)) {
        expect(document.getElementById(id), `${attr}="${id}"`).not.toBeNull();
      }
    }
  }
}

let h: Harness;

beforeEach(() => {
  h = makeHarness();
});

afterEach(async () => {
  cleanup();
  await h.db.delete();
});

describe('stock accessibility (jsdom)', () => {
  it('loading and empty states', async () => {
    renderStock(h);
    expectAccessible();
    await screen.findByText(/No coffees yet/);
    expectAccessible();
  });

  it('the list with every group open, and the add sheet', async () => {
    await h.commands.addBag({ name: 'A', ageChip: 'two_weeks' });
    await h.commands.addBag({ name: 'B', storage: 'frozen' });
    const c = await h.commands.addBag({ name: 'C' });
    await h.commands.finishBag(c.id);
    renderStock(h);
    fireEvent.click(await screen.findByRole('button', { name: 'Finished (1)' }));
    expectAccessible();
    fireEvent.click(screen.getByRole('button', { name: 'Add a coffee' }));
    await screen.findByRole('dialog', { name: 'Add a coffee' });
    await screen.findByRole('checkbox', { name: /AeroPress/ });
    fireEvent.click(screen.getByRole('button', { name: 'Add origin, process or a link' }));
    fireEvent.click(screen.getByRole('button', { name: 'Use the exact roast date' }));
    expectAccessible();
  });

  it('a bag page, open and finished, with the grams sheet', async () => {
    const bag = await h.commands.addBag({ name: 'Kenya AA', ageChip: 'two_weeks' });
    const { router } = renderStock(h, `/stock/${bag.id}`);
    expectAccessible();
    await screen.findByRole('heading', { level: 1, name: 'Kenya AA' });
    await screen.findByRole('button', { name: 'Correct grams' });
    expectAccessible();
    fireEvent.click(screen.getByRole('button', { name: 'Correct grams' }));
    await screen.findByRole('dialog', { name: 'Correct grams' });
    expectAccessible();
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    await h.commands.finishBag(bag.id);
    await screen.findByText(/Finished on/);
    expectAccessible();
    await act(() => router.navigate('/stock/missing'));
    await screen.findByText('This coffee is not here any more.');
    expectAccessible();
  });
});
