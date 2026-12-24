/*
 * Tile: the small square label at the start of a list row in the design system, such as
 * "SUN" for a day or "1" for a rank. Accent tone marks planned or highlighted rows;
 * chip tone is the quiet default. Text stays short (up to 3 characters).
 */
import { cn } from '../lib/utils';

export interface TileProps {
  children: string;
  tone?: 'accent' | 'chip';
  /** Spoken instead of the short text, such as "Sunday" for "SUN". */
  accessibleLabel?: string;
  className?: string;
}

export function Tile({ children, tone = 'chip', accessibleLabel, className }: TileProps) {
  return (
    <span
      className={cn(
        'inline-flex min-h-8 min-w-8 items-center justify-center rounded-sm px-0.5 text-caption-2 font-bold uppercase',
        tone === 'accent' ? 'bg-accent text-accent-text' : 'bg-chip text-text',
        className,
      )}
    >
      {accessibleLabel ? (
        <>
          <span aria-hidden>{children}</span>
          <span className="sr-only">{accessibleLabel}</span>
        </>
      ) : (
        children
      )}
    </span>
  );
}
