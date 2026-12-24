/*
 * ConfirmDialog: a centred dialog for confirmations only ("Finish this bag?").
 * Built on Radix AlertDialog: focus is trapped, focus starts on Cancel (the safe choice),
 * Escape cancels, and a tap outside does nothing, so a confirmation is never made by
 * accident. For forms or longer content use Sheet.
 *
 * `destructive` styles the confirm button as danger (for removing or finishing things);
 * otherwise it is the screen's primary glass button.
 */
import * as AlertDialog from '@radix-ui/react-alert-dialog';
import type { ReactNode } from 'react';

import { cn } from '../lib/utils';
import { useControllableOpen } from '../hooks/use-controllable-open';
import { Button } from './button';

export interface ConfirmDialogProps {
  /** The question, such as "Finish Monsoon Valley Honey?". */
  title: string;
  /** What happens if they confirm, in one or two sentences. */
  description: string;
  /** Confirm button label, verb first ("Finish bag"). */
  confirmLabel: string;
  /** Cancel button label. Default "Cancel". */
  cancelLabel?: string;
  onConfirm: () => void;
  /** Style the confirm button as a danger action. */
  destructive?: boolean;
  /** Element that opens the dialog. Leave out when you control `open`. */
  trigger?: ReactNode;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  className?: string;
}

export function ConfirmDialog({
  title,
  description,
  confirmLabel,
  cancelLabel = 'Cancel',
  onConfirm,
  destructive = false,
  trigger,
  open: openProp,
  defaultOpen,
  onOpenChange,
  className,
}: ConfirmDialogProps) {
  const [open, setOpen] = useControllableOpen(openProp, defaultOpen, onOpenChange);
  return (
    <AlertDialog.Root open={open} onOpenChange={setOpen}>
      {trigger ? <AlertDialog.Trigger asChild>{trigger}</AlertDialog.Trigger> : null}
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="bd-overlay fixed inset-0 z-40 bg-black/40" />
        <AlertDialog.Content
          className={cn(
            'bd-dialog glass-surface fixed top-1/2 left-1/2 z-50 w-[min(calc(100vw-32px),360px)]',
            '-translate-x-1/2 -translate-y-1/2 rounded-lg border p-6 text-text shadow-xl outline-none',
            // Large text can make a dialog taller than the screen.
            'max-h-[calc(100dvh-32px)] overflow-y-auto',
            className,
          )}
        >
          <AlertDialog.Title className="text-title-s font-semibold text-text">
            {title}
          </AlertDialog.Title>
          <AlertDialog.Description className="mt-2 text-body text-text-muted">
            {description}
          </AlertDialog.Description>
          <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <AlertDialog.Cancel asChild>
              <Button variant="secondary">{cancelLabel}</Button>
            </AlertDialog.Cancel>
            <AlertDialog.Action asChild>
              <Button variant={destructive ? 'danger' : 'primary'} onClick={onConfirm}>
                {confirmLabel}
              </Button>
            </AlertDialog.Action>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
