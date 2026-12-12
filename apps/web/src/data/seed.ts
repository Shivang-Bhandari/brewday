/**
 * First-open defaults (wave 1 brief section 3.8). Runs from the database's ready event,
 * inside one read-write transaction over settings and methods. IndexedDB serialises
 * read-write transactions on the same tables, so two tabs opening at once write the
 * defaults only once: the second sees a settings row and does nothing.
 *
 * Takes a plain Dexie (not BrewdayDB) so db.ts can call it without an import cycle.
 */
import type { Dexie } from 'dexie';

import { newId } from '../contracts';
import type { BrewMethod, Settings } from '../contracts';
import { toISODateTime, type Clock } from './clock';
import { DEFAULT_METHODS, DEFAULT_SETTINGS } from './defaults';

/** Returns true when it wrote the defaults, false when settings already existed. */
export async function seedIfEmpty(db: Dexie, now: Clock): Promise<boolean> {
  const settings = db.table<Settings, string>('settings');
  const methods = db.table<BrewMethod, string>('methods');
  return db.transaction('rw', [settings, methods], async () => {
    if ((await settings.count()) > 0) return false;
    const stamp = toISODateTime(now());
    await settings.add({ id: newId(), createdAt: stamp, updatedAt: stamp, ...DEFAULT_SETTINGS });
    await methods.bulkAdd(
      DEFAULT_METHODS.map((m) => ({ id: newId(), createdAt: stamp, updatedAt: stamp, ...m })),
    );
    return true;
  });
}
