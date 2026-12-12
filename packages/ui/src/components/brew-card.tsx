/*
 * BrewCard: the design system's one custom component. It shows a cup to brew (today's
 * pick) on a solid colour card: an eyebrow line ("8:00 AM · AEROPRESS"), the coffee's
 * name in Fraunces, a detail line, and up to two actions.
 *
 * Put Buttons with variant="onCard" in `actions`. In green bean they are clear glass on the
 * leaf-green card; in guava-plum, whose card is white, they use the action glass.
 * The card is a <section> named by its title, so screen readers can jump to it.
 */
import { useId, type ReactNode } from 'react';

import { cn } from '../lib/utils';

export interface BrewCardProps {
  /** Small line above the name, such as the time and method. Shown in capitals. */
  eyebrow?: string;
  /** The coffee's name. Also the section's accessible name. */
  title: string;
  /** One line under the name, such as roast, ratio and temperature. */
  details?: ReactNode;
  /** Extra content between the details and the actions, such as a FreshnessBar. */
  children?: ReactNode;
  /** Buttons with variant="onCard". The first one usually grows to fill the row. */
  actions?: ReactNode;
  /** Heading level of the title. Default 2. */
  headingLevel?: 2 | 3;
  className?: string;
}

export function BrewCard({
  eyebrow,
  title,
  details,
  children,
  actions,
  headingLevel = 2,
  className,
}: BrewCardProps) {
  const titleId = useId();
  const Heading = headingLevel === 2 ? 'h2' : 'h3';
  return (
    <section
      aria-labelledby={titleId}
      className={cn(
        'rounded-lg border border-border bg-card p-4 text-card-text [--focus:var(--card-text)]',
        className,
      )}
    >
      {eyebrow ? (
        <p className="text-caption font-semibold tracking-wide text-card-sub uppercase">
          {eyebrow}
        </p>
      ) : null}
      <Heading id={titleId} className="mt-1 font-display text-display-m text-card-text">
        {title}
      </Heading>
      {details ? <p className="mt-1 text-footnote text-card-sub">{details}</p> : null}
      {children ? <div className="mt-3">{children}</div> : null}
      {actions ? <div className="mt-4 flex gap-2 [&>*:first-child]:flex-1">{actions}</div> : null}
    </section>
  );
}
