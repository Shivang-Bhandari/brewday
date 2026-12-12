/**
 * Registers the service worker that vite-plugin-pwa generates (dist/sw.js) and runs the
 * prompt-style update flow by hand, with the standard service worker API only:
 *
 * - a new version installs and waits (the generated worker never skips waiting itself);
 * - onNeedRefresh fires when one is waiting while this page is controlled by the old one;
 * - the returned function tells the waiting worker to take over (the generated worker
 *   answers { type: 'SKIP_WAITING' }), and the page reloads once it has.
 *
 * vite-plugin-pwa's own virtual:pwa-register does the same through workbox-window, but
 * that package is not a dependency of the app (pnpm keeps it private to the plugin), and
 * adding one needs the owner. This file needs none.
 */
import type { RegisterOptions, RegisterSW } from './updatePrompt';

export interface RegisterEnv {
  /** navigator.serviceWorker; undefined where the browser has none (or not a secure origin). */
  container: ServiceWorkerContainer | undefined;
  /** Reloads the page. Defaults to location.reload. */
  reload: () => void;
  swUrl: string;
  scope: string;
}

function defaultEnv(): RegisterEnv {
  return {
    container:
      typeof navigator !== 'undefined' && 'serviceWorker' in navigator
        ? navigator.serviceWorker
        : undefined,
    reload: () => window.location.reload(),
    // BASE_URL is '/' unless the app is built to live under a folder (vite.config.ts).
    swUrl: `${import.meta.env.BASE_URL}sw.js`,
    scope: import.meta.env.BASE_URL,
  };
}

export function createRegisterSW(env: Partial<RegisterEnv> = {}): RegisterSW {
  const { container, reload, swUrl, scope } = { ...defaultEnv(), ...env };

  return (options: RegisterOptions) => {
    if (!container) return () => Promise.resolve();

    let armed = false;
    let reloaded = false;
    /** An update is waiting: tell the app, and reload once the new worker takes over. */
    const needRefresh = () => {
      if (!armed) {
        armed = true;
        container.addEventListener('controllerchange', () => {
          if (reloaded) return;
          reloaded = true;
          reload();
        });
      }
      options.onNeedRefresh?.();
    };

    /** A worker that finishes installing while an old one controls the page is an update. */
    const watch = (worker: ServiceWorker | null) => {
      if (!worker) return;
      const check = () => {
        if (worker.state === 'installed' && container.controller) needRefresh();
      };
      if (worker.state === 'installed') check();
      else worker.addEventListener('statechange', check);
    };

    const registered = container.register(swUrl, { scope }).then(
      (registration) => {
        if (registration.waiting && container.controller) needRefresh();
        else watch(registration.installing);
        registration.addEventListener('updatefound', () => watch(registration.installing));
        options.onRegisteredSW?.(swUrl, registration);
        return registration;
      },
      (error: unknown) => {
        options.onRegisterError?.(error);
        return undefined;
      },
    );

    return async () => {
      const registration = await registered;
      registration?.waiting?.postMessage({ type: 'SKIP_WAITING' });
    };
  };
}
