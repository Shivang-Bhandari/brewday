/**
 * Data safety for installed apps (wave 3 brief section 3): some browsers grant persistent
 * storage more readily to an installed app, so the first time Brewday opens as an
 * installed app (standalone), it asks again. Asked once per device, so a browser that
 * shows a permission prompt (Firefox) does not show it on every open. Settings already
 * shows whether the data is kept.
 */

/** localStorage key for "already asked while installed". A device flag, not app data. */
export const STANDALONE_PERSIST_KEY = 'brewday.persist-asked-standalone';

export interface StandalonePersistEnv {
  /** True when the app runs as an installed app. */
  isStandalone(): boolean;
  /** navigator.storage.persisted(); undefined when the browser cannot say. */
  persisted(): Promise<boolean | undefined>;
  /** DataCommands.requestPersistentStorage. */
  request(): Promise<boolean>;
  flags: Pick<Storage, 'getItem' | 'setItem'>;
}

export type StandalonePersistOutcome =
  'not_standalone' | 'already_asked' | 'already_kept' | 'granted' | 'refused';

export async function persistOnFirstStandaloneOpen(
  env: StandalonePersistEnv,
): Promise<StandalonePersistOutcome> {
  if (!env.isStandalone()) return 'not_standalone';
  if (env.flags.getItem(STANDALONE_PERSIST_KEY) !== null) return 'already_asked';
  if ((await env.persisted()) === true) {
    env.flags.setItem(STANDALONE_PERSIST_KEY, 'kept');
    return 'already_kept';
  }
  const granted = await env.request();
  env.flags.setItem(STANDALONE_PERSIST_KEY, granted ? 'granted' : 'refused');
  return granted ? 'granted' : 'refused';
}

/** The browser's own answers: display-mode standalone, or iOS Safari's Home Screen flag. */
export function browserStandalonePersistEnv(request: () => Promise<boolean>): StandalonePersistEnv {
  return {
    isStandalone: () =>
      window.matchMedia?.('(display-mode: standalone)').matches === true ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true,
    persisted: async () => {
      const storage = navigator.storage as StorageManager | undefined;
      if (!storage || typeof storage.persisted !== 'function') return undefined;
      try {
        return await storage.persisted();
      } catch {
        return undefined;
      }
    },
    request,
    flags: window.localStorage,
  };
}
