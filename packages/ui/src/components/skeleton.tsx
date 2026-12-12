/*
 * Skeleton and Loading: the shared loading pattern.
 * - Skeleton is one grey placeholder block, hidden from screen readers. Size it with
 *   className (for example "h-6 w-40"). It pulses gently unless reduced motion is set.
 * - Loading wraps skeletons in a polite status region that says "Loading" (or `label`)
 *   once, so screen reader users know the screen is not empty.
 * Screens usually do not use these directly; they pass a Loading as Loaded's fallback.
 */
import type { ReactNode } from 'react';

import { cn } from '../lib/utils';

export interface SkeletonProps {
  className?: string;
}

export function Skeleton({ className }: SkeletonProps) {
  return <div aria-hidden className={cn('bd-skeleton h-4 w-full rounded-sm bg-chip', className)} />;
}

export interface LoadingProps {
  /** Spoken text. Default "Loading". */
  label?: string;
  /** The skeleton layout to show. Default three lines. */
  children?: ReactNode;
  className?: string;
}

export function Loading({ label = 'Loading', children, className }: LoadingProps) {
  return (
    <div role="status" aria-busy="true" className={cn('flex flex-col gap-3', className)}>
      <span className="sr-only">{label}</span>
      {children ?? (
        <>
          <Skeleton className="h-6 w-2/5" />
          <Skeleton className="h-24 rounded-lg" />
          <Skeleton className="h-4 w-3/5" />
        </>
      )}
    </div>
  );
}
