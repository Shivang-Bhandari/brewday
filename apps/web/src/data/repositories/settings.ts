import type { Settings } from '../../contracts';
import type { BrewdayDB } from '../db';
import { RecordNotFoundError } from '../errors';

/** The one settings row (the seed writes it on first open). */
export function getSettings(db: BrewdayDB): Promise<Settings | undefined> {
  return db.settings.toCollection().first();
}

export async function requireSettings(db: BrewdayDB): Promise<Settings> {
  const settings = await getSettings(db);
  if (!settings) throw new RecordNotFoundError('settings', 'the settings row');
  return settings;
}
