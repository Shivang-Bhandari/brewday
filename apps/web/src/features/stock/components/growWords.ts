/** Choices for where a coffee was grown (the Kaapi passport reads these fields). */
import { COFFEE_REGIONS, harvestText, recentHarvestYears } from '../../../core';
import type { BagRegion, ISODate } from '../../../contracts';

/** The value the drop-down uses for "nothing chosen"; the bag then has no region. */
export const NO_REGION = '';

export const REGION_OPTIONS: readonly { value: BagRegion | typeof NO_REGION; label: string }[] = [
  { value: NO_REGION, label: 'Not set' },
  ...COFFEE_REGIONS.map((r) => ({ value: r.id, label: r.name })).sort((a, b) =>
    a.label.localeCompare(b.label),
  ),
  { value: 'elsewhere', label: 'Outside India, or a blend' },
];

export const HARVEST_UNKNOWN = 'unknown';

/** The last three crop seasons and "Not sure", plus the bag's own season if it is older. */
export function harvestOptions(today: ISODate, current?: number) {
  const years = recentHarvestYears(today);
  if (current !== undefined && !years.includes(current)) years.push(current);
  years.sort((a, b) => b - a);
  return [
    ...years.map((y) => ({ value: String(y), label: harvestText(y) })),
    { value: HARVEST_UNKNOWN, label: 'Not sure' },
  ];
}
