/*
 * Sheet: a bottom sheet for a focused task that keeps the screen behind it, such as
 * swapping today's coffee or editing a bag. Built on Radix Dialog, so focus is trapped
 * inside while it is open and returns to the trigger when it closes. A sheet opened without
 * a `trigger` gives focus back to whatever had it, usually the button that opened it.
 *
 * Closes with Escape, the Close button, a tap on the dimmed backdrop, or a downward
 * swipe on the grab handle area. The title is required: it names the sheet for
 * screen readers. Use Dialog (ConfirmDialog) for yes/no confirmations instead.
 */
import * as RadixDialog from '@radix-ui/react-dialog';
import { useRef, useState, type PointerEvent, type ReactNode } from 'react';

import { cn } from '../lib/utils';
import { useControllableOpen } from '../hooks/use-controllable-open';
import { IconButton } from './icon-button';
import { CloseIcon } from './icons';

/** Drag distance in px past which letting go closes the sheet. */
export const SHEET_SWIPE_CLOSE_PX = 80;

export interface SheetProps {
  /** Visible title, also the sheet's accessible name. */
  title: string;
  /** One line under the title; also read out when the sheet opens. */
  description?: string;
  /** The sheet's body. */
  children: ReactNode;
  /** Actions pinned under the body, such as one primary Button. */
  footer?: ReactNode;
  /** Element that opens the sheet (usually a Button). Leave out when you control `open`. */
  trigger?: ReactNode;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Accessible name of the close button. Default "Close". */
  closeLabel?: string;
  className?: string;
}

export function Sheet({
  title,
  description,
  children,
  footer,
  trigger,
  open: openProp,
  defaultOpen,
  onOpenChange,
  closeLabel = 'Close',
  className,
}: SheetProps) {
  const [open, setOpen] = useControllableOpen(openProp, defaultOpen, onOpenChange);
  const [dragY, setDragY] = useState(0);
  const start = useRef<number | null>(null);
  const openedFrom = useRef<HTMLElement | null>(null);

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    // Buttons in the header (Close) keep their own clicks; capture would swallow them.
    if (e.button !== 0 || (e.target as Element).closest('button')) return;
    start.current = e.clientY;
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (start.current === null) return;
    setDragY(Math.max(0, e.clientY - start.current));
  };
  const onPointerEnd = (e: PointerEvent<HTMLDivElement>) => {
    if (start.current === null) return;
    const distance = e.clientY - start.current;
    start.current = null;
    setDragY(0);
    if (distance > SHEET_SWIPE_CLOSE_PX) setOpen(false);
  };

  return (
    <RadixDialog.Root open={open} onOpenChange={setOpen}>
      {trigger ? <RadixDialog.Trigger asChild>{trigger}</RadixDialog.Trigger> : null}
      <RadixDialog.Portal>
        <RadixDialog.Overlay className="bd-overlay fixed inset-0 z-40 bg-black/40" />
        <RadixDialog.Content
          {...(description ? {} : { 'aria-describedby': undefined })}
          onOpenAutoFocus={() => {
            // Runs before focus moves into the sheet.
            const from = document.activeElement;
            openedFrom.current = from instanceof HTMLElement ? from : null;
          }}
          onCloseAutoFocus={(e) => {
            // With a trigger Radix does this itself; without one it would drop focus.
            if (trigger) return;
            e.preventDefault();
            if (openedFrom.current?.isConnected) openedFrom.current.focus();
          }}
          style={dragY ? { transform: `translateY(${dragY}px)` } : undefined}
          className={cn(
            'bd-sheet glass-surface fixed inset-x-0 bottom-0 z-50 mx-auto flex max-h-[90dvh] w-full max-w-lg flex-col',
            'rounded-t-lg border border-b-0 text-text shadow-[0_-8px_30px_rgba(0,0,0,0.18)]',
            'pb-[max(env(safe-area-inset-bottom),16px)] outline-none',
            className,
          )}
        >
          <div
            data-testid="sheet-drag-area"
            className="shrink-0 cursor-grab touch-none px-4 pt-2"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerEnd}
            onPointerCancel={onPointerEnd}
          >
            <div aria-hidden className="mx-auto h-1.5 w-10 rounded-pill bg-text-muted/40" />
            <div className="mt-2 flex items-start justify-between gap-3">
              <div className="min-w-0 pt-2">
                <RadixDialog.Title className="text-title-s font-semibold text-text">
                  {title}
                </RadixDialog.Title>
                {description ? (
                  <RadixDialog.Description className="mt-1 text-subhead text-text-muted">
                    {description}
                  </RadixDialog.Description>
                ) : null}
              </div>
              <RadixDialog.Close asChild>
                <IconButton label={closeLabel} icon={<CloseIcon size={20} />} variant="quiet" />
              </RadixDialog.Close>
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-4 pt-3 pb-2">{children}</div>
          {footer ? <div className="flex shrink-0 flex-col gap-2 px-4 pt-2">{footer}</div> : null}
        </RadixDialog.Content>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  );
}
