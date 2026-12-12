// @vitest-environment jsdom
import '../test/dom';

import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { SortableList, type SortableItem } from './sortable-list';

const start: SortableItem[] = [
  { id: 'a', label: 'Monsoon Valley Honey' },
  { id: 'b', label: 'Shade Grove Washed' },
  { id: 'c', label: 'Old Estate Washed' },
];

function Ranks({ onReorder }: { onReorder?: (ids: string[]) => void }) {
  const [items, setItems] = useState(start);
  return (
    <SortableList
      label="Your bags, favourite first"
      items={items}
      onReorder={(ids) => {
        onReorder?.(ids);
        setItems(ids.map((id) => items.find((i) => i.id === id)!));
      }}
    />
  );
}

function names() {
  const list = screen.getByRole('list', { name: 'Your bags, favourite first' });
  return within(list)
    .getAllByRole('listitem')
    .map((li) => li.textContent?.replace(/^\d+/, ''));
}

/** jsdom has no layout. Stack the rows 56 px apart so dnd-kit's keyboard moves can measure them. */
function stackRows() {
  const rows = screen.getAllByRole('listitem');
  rows.forEach((row) => {
    row.getBoundingClientRect = () => {
      const index = screen.getAllByRole('listitem').indexOf(row);
      const top = index * 56;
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

describe('SortableList', () => {
  it('names the list and every control after its item', () => {
    render(<Ranks />);
    expect(screen.getByRole('list', { name: 'Your bags, favourite first' })).toBeTruthy();
    const handle = screen.getByRole('button', { name: 'Reorder Monsoon Valley Honey' });
    expect(handle.getAttribute('aria-roledescription')).toBe('sortable');
    expect(handle.getAttribute('aria-describedby')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Move Monsoon Valley Honey down' })).toBeTruthy();
    expect(
      (screen.getByRole('button', { name: 'Move Monsoon Valley Honey up' }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);
    expect(
      (screen.getByRole('button', { name: 'Move Old Estate Washed down' }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);
  });

  it('moves with the Move buttons, announces it, and keeps focus on the moved row', async () => {
    const onReorder = vi.fn();
    render(<Ranks onReorder={onReorder} />);
    fireEvent.click(screen.getByRole('button', { name: 'Move Monsoon Valley Honey down' }));
    expect(onReorder).toHaveBeenCalledWith(['b', 'a', 'c']);
    expect(names()).toEqual(['Shade Grove Washed', 'Monsoon Valley Honey', 'Old Estate Washed']);
    expect(
      screen.getByText('Monsoon Valley Honey moved to position 2 of 3.').getAttribute('role'),
    ).toBe('status');
    await waitFor(() =>
      expect(document.activeElement).toBe(
        screen.getByRole('button', { name: 'Move Monsoon Valley Honey down' }),
      ),
    );
  });

  it('reorders from the keyboard: Space lifts, arrow moves, Space drops', async () => {
    const onReorder = vi.fn();
    render(<Ranks onReorder={onReorder} />);
    stackRows();
    const handle = screen.getByRole('button', { name: 'Reorder Monsoon Valley Honey' });
    handle.focus();
    await press(handle, 'Space', ' ');
    await press(document, 'ArrowDown', 'ArrowDown');
    expect(document.body.textContent).toContain('Monsoon Valley Honey moved to position 2 of 3.');
    await press(document, 'Space', ' ');
    expect(onReorder).toHaveBeenCalledWith(['b', 'a', 'c']);
    expect(document.body.textContent).toContain('Monsoon Valley Honey dropped at position 2 of 3.');
  });

  it('cancels a keyboard move with Escape', async () => {
    const onReorder = vi.fn();
    render(<Ranks onReorder={onReorder} />);
    stackRows();
    const handle = screen.getByRole('button', { name: 'Reorder Shade Grove Washed' });
    handle.focus();
    await press(handle, 'Space', ' ');
    await press(document, 'ArrowDown', 'ArrowDown');
    await press(document, 'Escape', 'Escape');
    expect(onReorder).not.toHaveBeenCalled();
  });
});
