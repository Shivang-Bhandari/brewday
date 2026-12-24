// @vitest-environment jsdom
import '../test/dom';

import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { Button } from './button';
import { ConfirmDialog } from './dialog';
import { Sheet, SHEET_SWIPE_CLOSE_PX } from './sheet';

function openSheet() {
  render(
    <Sheet
      title="Swap today's coffee"
      description="Pick another bag for this cup."
      trigger={<Button>Swap</Button>}
      footer={<Button variant="primary">Use this bag</Button>}
    >
      <p>Body</p>
    </Sheet>,
  );
  const trigger = screen.getByRole('button', { name: 'Swap' });
  trigger.focus();
  fireEvent.click(trigger);
  return trigger;
}

describe('Sheet', () => {
  it('opens as a dialog named by its title and described by its description', () => {
    openSheet();
    const dialog = screen.getByRole('dialog', { name: "Swap today's coffee" });
    expect(dialog.getAttribute('aria-describedby')).toBeTruthy();
    expect(screen.getByText('Pick another bag for this cup.')).toBeTruthy();
    expect(dialog.contains(document.activeElement)).toBe(true);
  });

  it('closes on Escape and gives focus back to the trigger', async () => {
    const trigger = openSheet();
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    await waitFor(() => expect(document.activeElement).toBe(trigger));
  });

  it('gives focus back to the button that opened it when it has no trigger', async () => {
    function Controlled() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <Button onClick={() => setOpen(true)}>Add a coffee</Button>
          <Sheet
            title="Add a coffee"
            open={open}
            onOpenChange={setOpen}
            footer={<Button onClick={() => setOpen(false)}>Save</Button>}
          >
            <p>Body</p>
          </Sheet>
        </>
      );
    }
    render(<Controlled />);
    const opener = screen.getByRole('button', { name: 'Add a coffee' });
    opener.focus();
    fireEvent.click(opener);
    expect(screen.getByRole('dialog').contains(document.activeElement)).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(document.activeElement).toBe(opener));
  });

  it('closes with its Close button', () => {
    openSheet();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('closes on a downward swipe past the threshold, not on a short one', () => {
    const onOpenChange = vi.fn();
    render(
      <Sheet title="Edit bag" open onOpenChange={onOpenChange}>
        <p>Body</p>
      </Sheet>,
    );
    const area = screen.getByTestId('sheet-drag-area');
    fireEvent.pointerDown(area, { clientY: 100, button: 0, pointerId: 1 });
    fireEvent.pointerMove(area, { clientY: 130, pointerId: 1 });
    fireEvent.pointerUp(area, { clientY: 130, pointerId: 1 });
    expect(onOpenChange).not.toHaveBeenCalled();

    fireEvent.pointerDown(area, { clientY: 100, button: 0, pointerId: 1 });
    fireEvent.pointerMove(area, { clientY: 100 + SHEET_SWIPE_CLOSE_PX + 20, pointerId: 1 });
    fireEvent.pointerUp(area, { clientY: 100 + SHEET_SWIPE_CLOSE_PX + 20, pointerId: 1 });
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('has no description reference when no description is given', () => {
    render(
      <Sheet title="Edit bag" defaultOpen>
        <p>Body</p>
      </Sheet>,
    );
    expect(
      screen.getByRole('dialog', { name: 'Edit bag' }).getAttribute('aria-describedby'),
    ).toBeNull();
  });
});

describe('ConfirmDialog', () => {
  function setup(destructive = false) {
    const onConfirm = vi.fn();
    render(
      <ConfirmDialog
        title="Finish Kenya AA?"
        description="It leaves your rotation. Its brews stay in your log."
        confirmLabel="Finish bag"
        onConfirm={onConfirm}
        destructive={destructive}
        trigger={<Button>Finish</Button>}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Finish' }));
    return onConfirm;
  }

  it('is an alert dialog named by its question, with focus on Cancel', () => {
    setup();
    const dialog = screen.getByRole('alertdialog', { name: 'Finish Kenya AA?' });
    expect(dialog.textContent).toContain('Its brews stay in your log.');
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Cancel' }));
  });

  it('confirms with the confirm button and closes', async () => {
    const onConfirm = setup();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Finish bag' }));
    });
    expect(onConfirm).toHaveBeenCalledOnce();
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('cancels on Escape without confirming', () => {
    const onConfirm = setup();
    fireEvent.keyDown(screen.getByRole('alertdialog'), { key: 'Escape' });
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('styles a destructive confirm as danger', () => {
    setup(true);
    expect(screen.getByRole('button', { name: 'Finish bag' }).className).toContain('border-danger');
  });
});
