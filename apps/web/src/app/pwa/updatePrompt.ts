/**
 * The service worker update prompt (wave 3 brief section 3). Registration uses the
 * prompt style: a new version installs in the background and waits; the app shows a
 * quiet banner, and only the person's Reload swaps it in. No automatic reloads.
 *
 * The register function is injected (createRegisterSW in the app, a mock in
 * tests), so this logic is tested without a browser.
 */

/** Callbacks of a register function (named as in vite-plugin-pwa's RegisterSWOptions). */
export interface RegisterOptions {
  onNeedRefresh?: () => void;
  onRegisteredSW?: (swUrl: string, registration: ServiceWorkerRegistration | undefined) => void;
  onRegisterError?: (error: unknown) => void;
}

/** Registers the service worker; resolves the returned function to activate a waiting one. */
export type RegisterSW = (options: RegisterOptions) => (reloadPage?: boolean) => Promise<void>;

export interface UpdatePrompt {
  /** True once a new version is installed and waiting. */
  getSnapshot(): boolean;
  subscribe(listener: () => void): () => void;
  /** Activates the waiting version; the page reloads once it takes control. */
  reload(): Promise<void>;
}

export interface UpdatePromptOptions {
  /** Where "page became visible" is heard, to check for a new version. Defaults to document. */
  visibility?: Pick<Document, 'addEventListener' | 'visibilityState'>;
  /** Logs a failed registration. Defaults to console.warn. */
  warn?: (message: string, error: unknown) => void;
}

/**
 * Registers the service worker once and tracks whether an update is waiting. An app
 * that stays open (installed apps often do) also checks for a new version each time the
 * page becomes visible again.
 */
export function createUpdatePrompt(
  register: RegisterSW,
  options: UpdatePromptOptions = {},
): UpdatePrompt {
  const visibility = options.visibility ?? (typeof document === 'undefined' ? undefined : document);
  const warn = options.warn ?? ((message, error) => console.warn(message, error));
  const listeners = new Set<() => void>();
  let waiting = false;

  const updateSW = register({
    onNeedRefresh() {
      if (waiting) return;
      waiting = true;
      for (const listener of listeners) listener();
    },
    onRegisteredSW(_swUrl, registration) {
      if (!registration || !visibility) return;
      visibility.addEventListener('visibilitychange', () => {
        if (visibility.visibilityState !== 'visible') return;
        registration.update().catch(() => {
          // Offline or the host is down: the next visit checks again.
        });
      });
    },
    onRegisterError(error) {
      warn('Brewday: the offline service worker could not be registered.', error);
    },
  });

  return {
    getSnapshot: () => waiting,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    reload: () => updateSW(true),
  };
}
