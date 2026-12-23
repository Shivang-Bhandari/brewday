/** Input checks at the edge of the data layer. Each throws DataValidationError. */
import { COFFEE_REGION_IDS, isISODate } from '../contracts';
import type { AgeChip, BagStorage, FreshnessCurve, ISODate, SwapReason } from '../contracts';
import { DataValidationError } from './errors';

export function check(condition: unknown, message: string, field?: string): asserts condition {
  if (!condition) throw new DataValidationError(message, field);
}

export function checkDate(value: unknown, field: string): asserts value is ISODate {
  check(typeof value === 'string' && isISODate(value), `${field} must be a YYYY-MM-DD date`, field);
}

export function checkNonNegative(value: unknown, field: string): asserts value is number {
  check(
    typeof value === 'number' && Number.isFinite(value) && value >= 0,
    `${field} must be 0 or more`,
    field,
  );
}

export function checkPositive(value: unknown, field: string): asserts value is number {
  check(
    typeof value === 'number' && Number.isFinite(value) && value > 0,
    `${field} must be more than 0`,
    field,
  );
}

export function checkInt(
  value: unknown,
  min: number,
  max: number,
  field: string,
): asserts value is number {
  check(
    typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max,
    `${field} must be a whole number from ${min} to ${max}`,
    field,
  );
}

export function checkBoolean(value: unknown, field: string): asserts value is boolean {
  check(typeof value === 'boolean', `${field} must be true or false`, field);
}

export function checkName(value: unknown, field: string): asserts value is string {
  check(typeof value === 'string' && value.trim().length > 0, `${field} must not be empty`, field);
}

export function checkSlot(value: unknown): asserts value is number {
  checkInt(value, 0, Number.MAX_SAFE_INTEGER, 'slot');
}

const STORAGES: readonly BagStorage[] = ['sealed', 'open', 'frozen'];
const AGE_CHIPS: readonly AgeChip[] = [
  'this_week',
  'two_weeks',
  'three_to_four_weeks',
  'older',
  'unknown',
];
const SWAP_REASONS: readonly SwapReason[] = [
  'prefer',
  'no_time',
  'ran_out',
  'someone_else',
  'mood',
];
const ROAST_LEVELS = ['light', 'medium', 'dark'] as const;

export function checkStorage(value: unknown): asserts value is BagStorage {
  check(
    STORAGES.includes(value as BagStorage),
    'storage must be sealed, open or frozen',
    'storage',
  );
}

export function checkAgeChip(value: unknown): asserts value is AgeChip {
  check(AGE_CHIPS.includes(value as AgeChip), 'ageChip is not a known age chip', 'ageChip');
}

export function checkSwapReason(value: unknown): asserts value is SwapReason {
  check(SWAP_REASONS.includes(value as SwapReason), 'reason is not a known swap reason', 'reason');
}

export function checkRoastLevel(value: unknown): void {
  check(
    (ROAST_LEVELS as readonly unknown[]).includes(value),
    'roastLevel must be light, medium or dark',
    'roastLevel',
  );
}

export function checkRegion(value: unknown): void {
  check(
    value === 'elsewhere' || (COFFEE_REGION_IDS as readonly unknown[]).includes(value),
    'region is not a known coffee region',
    'region',
  );
}

export function checkCurve(c: FreshnessCurve): void {
  for (const k of ['restDays', 'peakEndDay', 'fadeEndDay', 'floor'] as const) {
    checkNonNegative(c[k], `freshness.${k}`);
  }
  check(
    c.restDays <= c.peakEndDay && c.peakEndDay <= c.fadeEndDay,
    'freshness days must satisfy restDays <= peakEndDay <= fadeEndDay',
    'freshness',
  );
  check(c.floor <= 1, 'freshness.floor must be 1 or less', 'freshness.floor');
}
