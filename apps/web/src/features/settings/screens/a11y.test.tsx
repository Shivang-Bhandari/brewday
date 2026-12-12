/*
 * jsdom accessibility checks (axe cannot run here): every control has an accessible name,
 * one h1, and no id reference points at nothing.
 */
import { cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { makeHarness, renderSettings, type Harness } from '../testing/harness';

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

function expectAccessible() {
  for (const role of ROLES) {
    expect(screen.queryAllByRole(role, { name: '' }), `unnamed ${role}`).toEqual([]);
  }
  // With a sheet open, the screen behind it is hidden from screen readers.
  if (!screen.queryByRole('dialog')) {
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
  }
  for (const attr of ['aria-labelledby', 'aria-describedby', 'aria-controls', 'for']) {
    for (const el of document.body.querySelectorAll(`[${attr}]`)) {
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

describe('settings accessibility (jsdom)', () => {
  it('loading, loaded and with the method sheet open', async () => {
    renderSettings(h);
    expectAccessible();
    await screen.findByRole('slider', { name: 'Variety' });
    await screen.findByRole('button', { name: /Pour-over/ });
    expectAccessible();
    fireEvent.click(screen.getByRole('button', { name: 'Add a method' }));
    await screen.findByRole('dialog', { name: 'Add a method' });
    expectAccessible();
  });
});
