/*
 * Toast: a short message after an action, with an optional undo, such as "Brewed. Undo".
 * Toasts are announced politely (they never interrupt), stay for a few seconds, pause
 * while hovered or focused, and can be swiped down or dismissed. F8 moves focus to them.
 *
 * Put one <ToastProvider> near the root of the app, then call useToast() in a screen:
 *   const toast = useToast();
 *   toast.show({ message: 'Brewed.', actionLabel: 'Undo', onAction: undo, actionAltText: 'Undo the brew' });
 * Built on Radix Toast.
 */
import * as RadixToast from '@radix-ui/react-toast';
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';

import { cn } from '../lib/utils';
import { IconButton } from './icon-button';
import { CloseIcon } from './icons';

export interface ToastOptions {
  message: string;
  /** Short action label, such as "Undo". */
  actionLabel?: string;
  onAction?: () => void;
  /** How a screen reader user can do the action another way. Defaults to actionLabel. */
  actionAltText?: string;
  /** Milliseconds before it hides. Default 5000, or 8000 with an action. */
  duration?: number;
}

interface ToastItem extends ToastOptions {
  id: number;
  open: boolean;
}

export interface ToastApi {
  /** Shows a toast and returns its id. */
  show: (options: ToastOptions) => number;
  dismiss: (id: number) => void;
}

const ToastContext = createContext<ToastApi | null>(null);

/** The toast functions. Must be used inside <ToastProvider>. */
export function useToast(): ToastApi {
  const api = useContext(ToastContext);
  if (!api) throw new Error('useToast must be used inside <ToastProvider>');
  return api;
}

export interface ToastProviderProps {
  children: ReactNode;
  /** Distance from the bottom edge in px, so toasts sit above the tab bar. Default 88. */
  bottomOffset?: number;
}

export function ToastProvider({ children, bottomOffset = 88 }: ToastProviderProps) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id: number) => {
    setToasts((all) => all.map((t) => (t.id === id ? { ...t, open: false } : t)));
  }, []);

  const show = useCallback((options: ToastOptions) => {
    const id = nextId.current++;
    setToasts((all) => [...all.filter((t) => t.open), { ...options, id, open: true }]);
    return id;
  }, []);

  const api = useMemo<ToastApi>(() => ({ show, dismiss }), [show, dismiss]);

  return (
    <ToastContext.Provider value={api}>
      <RadixToast.Provider swipeDirection="down" label="Notification">
        {children}
        {toasts.map((t) => (
          <RadixToast.Root
            key={t.id}
            type="background"
            open={t.open}
            duration={t.duration ?? (t.actionLabel ? 8000 : 5000)}
            onOpenChange={(open) => {
              if (!open) {
                dismiss(t.id);
                // Drop closed toasts after their exit animation.
                setTimeout(() => setToasts((all) => all.filter((x) => x.id !== t.id)), 400);
              }
            }}
            className={cn(
              'bd-toast glass-surface flex min-h-12 items-center gap-2 rounded-md border py-1.5 pr-1.5 pl-4',
              'text-text shadow-lg',
            )}
          >
            <RadixToast.Description className="min-w-0 flex-1 text-subhead">
              {t.message}
            </RadixToast.Description>
            {t.actionLabel && t.onAction ? (
              <RadixToast.Action
                altText={t.actionAltText ?? t.actionLabel}
                onClick={t.onAction}
                className="min-h-11 cursor-pointer rounded-pill px-3 text-headline text-text underline underline-offset-4"
              >
                {t.actionLabel}
              </RadixToast.Action>
            ) : null}
            <RadixToast.Close asChild>
              <IconButton label="Dismiss" icon={<CloseIcon size={18} />} variant="quiet" />
            </RadixToast.Close>
          </RadixToast.Root>
        ))}
        <RadixToast.Viewport
          className="fixed inset-x-0 z-50 mx-auto flex w-full max-w-lg flex-col gap-2 px-4 outline-none"
          style={{ bottom: `calc(env(safe-area-inset-bottom) + ${bottomOffset}px)` }}
        />
      </RadixToast.Provider>
    </ToastContext.Provider>
  );
}
