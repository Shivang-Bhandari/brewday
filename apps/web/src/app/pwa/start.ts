/**
 * Starts the offline and install side of the app (wave 3 brief section 3): registers the
 * service worker with the update prompt, and asks again for persistent storage the first
 * time the app opens installed. Only the entry point calls it, so unit tests of the shell
 * never register a worker.
 */
import { data } from '../../data';
import { createRegisterSW } from './registerSW';
import { browserStandalonePersistEnv, persistOnFirstStandaloneOpen } from './standalonePersist';
import { createUpdatePrompt, type UpdatePrompt } from './updatePrompt';

export function startPwa(): UpdatePrompt {
  // Dev builds have no generated service worker; registering there would cache dev files.
  const prompt = createUpdatePrompt(
    import.meta.env.PROD ? createRegisterSW() : () => () => Promise.resolve(),
  );
  void persistOnFirstStandaloneOpen(
    browserStandalonePersistEnv(data.requestPersistentStorage),
  ).catch((error: unknown) =>
    console.warn('Brewday: could not ask to keep data on this device.', error),
  );
  return prompt;
}
