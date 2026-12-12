/*
 * EmptyState: what a screen shows when there is nothing to list yet, such as no bags.
 * An icon, one calm sentence in Fraunces, and at most one action. Show it only once the
 * data has loaded (use Loaded), never while it is still loading.
 */
import type { ReactNode } from 'react';

import { cn } from '../lib/utils';
import { CupIcon } from './icons';

export interface EmptyStateProps {
  /** One sentence, such as "No bags yet. Add the first one you have open." */
  message: string;
  /** A decorative icon. Default a cup. */
  icon?: ReactNode;
  /** One Button. Make it primary only if it is the screen's main action. */
  action?: ReactNode;
  className?: string;
}

export function EmptyState({ message, icon, action, className }: EmptyStateProps) {
  return (
    <div className={cn('flex flex-col items-center px-6 py-10 text-center', className)}>
      <div className="mb-4 flex size-16 items-center justify-center rounded-pill bg-chip text-text">
        {icon ?? <CupIcon size={32} />}
      </div>
      <p className="max-w-xs font-display text-display-m text-text">{message}</p>
      {action ? <div className="mt-6">{action}</div> : null}
    </div>
  );
}
