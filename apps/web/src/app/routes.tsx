import type { RouteObject } from 'react-router';

import { routes as onboardingRoutes } from '../features/onboarding';
import { routes as passportRoutes } from '../features/passport';
import { routes as rotationRoutes } from '../features/rotation';
import { routes as settingsRoutes } from '../features/settings';
import { routes as stockRoutes } from '../features/stock';
import { routes as todayRoutes } from '../features/today';
import { NotFound } from './NotFound';
import { RootLayout } from './RootLayout';
import { RouteError } from './RouteError';

/** Every feature's routes, in the order they are matched. */
export const featureRoutes: RouteObject[] = [
  ...onboardingRoutes,
  ...todayRoutes,
  ...rotationRoutes,
  ...stockRoutes,
  ...passportRoutes,
  ...settingsRoutes,
];

/** True in dev builds, or in a build made with VITE_DEV_KIT=true (for the axe test). */
export const devKitEnabled: boolean =
  import.meta.env.DEV || import.meta.env.VITE_DEV_KIT === 'true';

/*
 * The kit's import sits behind the build-time flag, so production builds drop the kit's
 * code entirely (it is not even precached by the service worker).
 */
const loadDevKit = devKitEnabled
  ? async () => ({ Component: (await import('./dev-kit/DevKit')).DevKit })
  : undefined;

/** Gives a route, and every child it has, the shell's error boundary unless it has one. */
function withErrorBoundary(route: RouteObject): RouteObject {
  const withBoundary = {
    ...route,
    errorElement: route.errorElement ?? <RouteError />,
  } as RouteObject;
  if (route.children) {
    return { ...withBoundary, children: route.children.map(withErrorBoundary) } as RouteObject;
  }
  return withBoundary;
}

export interface AppRoutesOptions {
  /** Defaults to every feature's routes. Tests pass their own. */
  features?: RouteObject[];
  /** Include /dev/kit. Defaults to devKitEnabled. */
  devKit?: boolean;
}

/**
 * The route tree: /dev/kit (dev builds only, outside the guard so it works with no data),
 * then one layout route that holds the onboarding guard and the tab bar, with every
 * feature route under it and a not-found page last.
 */
export function createAppRoutes({
  features = featureRoutes,
  devKit = devKitEnabled,
}: AppRoutesOptions = {}): RouteObject[] {
  const routes: RouteObject[] = [];
  if (devKit && loadDevKit) {
    routes.push({
      path: '/dev/kit',
      lazy: loadDevKit,
      errorElement: <RouteError standalone />,
    });
  }
  routes.push({
    path: '/',
    element: <RootLayout />,
    errorElement: <RouteError standalone />,
    children: [...features.map(withErrorBoundary), { path: '*', element: <NotFound /> }],
  });
  return routes;
}
