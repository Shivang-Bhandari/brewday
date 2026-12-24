/**
 * Decision core (wave 1, package 2). Pure functions only: no React, no Dexie, no clock,
 * no randomness, no I/O. Imports only from contracts. See docs/briefs/wave-1.md section 2.
 */
import type { CoreApi } from '../contracts';
import { dayWeight } from './days';
import { ageDays, defaultCurve, estimateRoastDate, freshnessFactor } from './freshness';
import { plan } from './plan';
import { gramsLeft } from './stock';

export { dayWeight, IMPORTANT_BONUS } from './days';
export {
  AGE_CHIP_DAYS,
  DEFAULT_CURVES,
  FRESH_START_FACTOR,
  UNKNOWN_AGE_FACTOR,
  ageDays,
  defaultCurve,
  estimateRoastDate,
  freshnessFactor,
} from './freshness';
export { bagState, dosesLeft, gramsLeft } from './stock';
export { plan } from './plan';
export { reasonText, weekdayName } from './plan/reasons';
export * from './passport';

/** The one CoreApi object the data layer and the planner worker use. */
export const core: CoreApi = {
  defaultCurve,
  estimateRoastDate,
  ageDays,
  freshnessFactor,
  dayWeight,
  gramsLeft,
  plan,
};
