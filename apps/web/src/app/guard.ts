import type { Settings } from '../contracts';

/** Where the onboarding guard sends a path. */
export type GuardResult =
  { kind: 'splash' } | { kind: 'redirect'; to: string } | { kind: 'render' };

export const ONBOARDING_PATH = '/onboarding';

function isOnboardingPath(pathname: string): boolean {
  return pathname === ONBOARDING_PATH || pathname.startsWith(`${ONBOARDING_PATH}/`);
}

/**
 * The onboarding guard (wave 1 brief 4.4):
 * - settings still loading (undefined): show the splash;
 * - onboarding not done: every route goes to /onboarding;
 * - onboarding done: /onboarding goes to /.
 */
export function guard(settings: Settings | undefined, pathname: string): GuardResult {
  if (settings === undefined) return { kind: 'splash' };
  const onOnboarding = isOnboardingPath(pathname);
  if (!settings.onboardingDone && !onOnboarding) return { kind: 'redirect', to: ONBOARDING_PATH };
  if (settings.onboardingDone && onOnboarding) return { kind: 'redirect', to: '/' };
  return { kind: 'render' };
}
