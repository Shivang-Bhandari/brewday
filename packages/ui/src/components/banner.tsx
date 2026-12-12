/*
 * Banner: a short message at the top of a screen, such as a planner warning ("Old Estate
 * will go stale before you finish it") or a tip. Tone "warning" adds a red warning icon;
 * the text stays in the normal text colour, because system red is below 4.5:1 on the
 * surface. The icon's meaning is also spoken ("Warning:"), so it never rests on colour.
 *
 * Pass `live` only when the banner appears because of something the person just did;
 * then it is announced politely. Banners present when a screen opens are not announced.
 */
import type { ReactNode } from 'react';

import { cn } from '../lib/utils';
import { AlertIcon, InfoIcon } from './icons';

export interface BannerProps {
  tone?: 'info' | 'warning';
  title?: string;
  children: ReactNode;
  /** One action, usually a secondary or quiet Button. */
  action?: ReactNode;
  /** Announce the banner when it appears. */
  live?: boolean;
  className?: string;
}

export function Banner({ tone = 'info', title, children, action, live, className }: BannerProps) {
  const warning = tone === 'warning';
  return (
    <div
      role={live ? 'status' : undefined}
      className={cn(
        'flex gap-3 rounded-md border p-3 text-text',
        warning ? 'border-danger/70 bg-surface' : 'border-border bg-surface',
        className,
      )}
    >
      {warning ? (
        <AlertIcon size={22} className="mt-px shrink-0 text-danger" />
      ) : (
        <InfoIcon size={22} className="mt-px shrink-0 text-text-muted" />
      )}
      <div className="min-w-0 flex-1">
        <p className="text-subhead">
          <span className="sr-only">{warning ? 'Warning: ' : 'Note: '}</span>
          {title ? <span className="font-semibold">{title} </span> : null}
          {children}
        </p>
        {action ? <div className="mt-2">{action}</div> : null}
      </div>
    </div>
  );
}
