/*
 * One passport stamp: the region, the crop years brewed, the day it was first brewed and
 * how many cups. All of it is text, so it scales with the phone's text size.
 */
import { cn } from '@brewday/ui/lib/utils';

import type { CoffeeRegionId } from '../../../contracts';
import { COFFEE_REGIONS, regionById, type RegionStamp } from '../../../core';
import { cropText, formatStampDate, plural } from './words';

const TILTS = ['-rotate-2', 'rotate-1', '-rotate-1', 'rotate-2', 'rotate-[1.5deg]'] as const;

/** Each state's stamps share an outline, as real visas do. */
const SHAPE: Record<CoffeeRegionId, string> = {
  bababudangiris: 'rounded-sm',
  chikmagalur: 'rounded-sm',
  manjarabad: 'rounded-sm',
  coorg: 'rounded-sm',
  biligiris: 'rounded-sm',
  wayanad: 'rounded-none',
  travancore: 'rounded-none',
  nilgiris: 'rounded-[28px]',
  anamalais: 'rounded-[28px]',
  pulneys: 'rounded-[28px]',
  sheveroys: 'rounded-[28px]',
  araku: 'rounded-[28px_8px]',
  koraput: 'rounded-[28px_8px]',
  brahmaputra: 'rounded-[8px_28px]',
};

export interface StampProps {
  stamp: RegionStamp;
  /** What the cups are counted over, such as "on hard days". */
  cupsNote?: string;
  /** Prints "Sample" on the stamp, for made-up coffees. */
  sample?: boolean;
  className?: string;
}

export function Stamp({ stamp, cupsNote, sample = false, className }: StampProps) {
  const { name } = regionById(stamp.region);
  const index = COFFEE_REGIONS.findIndex((r) => r.id === stamp.region);
  return (
    <span
      className={cn(
        'block border-2 border-text p-0.75 text-center text-text',
        SHAPE[stamp.region],
        TILTS[index % TILTS.length],
        className,
      )}
    >
      <span
        className={cn(
          'flex h-full flex-col items-center justify-center gap-1 border border-text/60 px-2 py-3',
          SHAPE[stamp.region],
        )}
      >
        {sample ? <span className="text-caption">Sample</span> : null}
        <span className="text-footnote font-bold tracking-wide uppercase">{name}</span>
        <span className="text-footnote">{cropText(stamp.harvestYears)}</span>
        <span className="text-caption text-text-muted">
          First cup {formatStampDate(stamp.firstDate)}
        </span>
        <span className="text-caption text-text-muted">
          {plural(stamp.cups, 'cup')}
          {cupsNote ? ` ${cupsNote}` : ''}
        </span>
      </span>
    </span>
  );
}
