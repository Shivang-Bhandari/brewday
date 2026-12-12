import type { Id } from './types';

/** The only way to make a record id. UUID v4 from the platform. */
export function newId(): Id {
  return crypto.randomUUID();
}
