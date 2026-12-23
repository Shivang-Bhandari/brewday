/*
 * PageHeader: the top of every screen, as in the design system's Today and Schedule
 * screens: a small eyebrow ("SATURDAY, 12 DEC") over a large Fraunces title, with an
 * optional action on the right. The title is the page's <h1>, and it names the browser tab
 * and the page for screen readers ("Schedule · Brewday", WCAG 2.4.2).
 */
import { useEffect, type ReactNode } from 'react';

import { cn } from '../lib/utils';

export interface PageHeaderProps {
  /** The screen's name, such as "Today". Rendered as the page's h1. */
  title: string;
  /** Small line above the title, such as the date. Shown in capitals. */
  eyebrow?: string;
  /** One control on the right, such as a quiet Button or an IconButton. */
  action?: ReactNode;
  className?: string;
}

export function PageHeader({ title, eyebrow, action, className }: PageHeaderProps) {
  useEffect(() => {
    document.title = `${title} · Brewday`;
  }, [title]);
  return (
    <header className={cn('flex items-end justify-between gap-3 pt-4 pb-3', className)}>
      <div className="min-w-0">
        {eyebrow ? (
          <p className="text-caption-2 font-semibold tracking-wide text-text-muted uppercase">
            {eyebrow}
          </p>
        ) : null}
        <h1 className="font-display text-display-xl wrap-anywhere text-text outline-none">
          {title}
        </h1>
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </header>
  );
}
