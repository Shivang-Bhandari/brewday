/**
 * Feature: passport, the Kaapi passport. A sketch map of India's coffee regions with a
 * stamp for each one brewed, and what was brewed on the hardest days. Opened from Beans.
 *
 * Routes: /passport, and /passport/:regionId for one region.
 * The code loads on first visit; the service worker precaches it, so it opens offline.
 */
import { createElement, lazy, Suspense, type ComponentType } from 'react';
import type { RouteObject } from 'react-router';

import { Loading } from '@brewday/ui/components/skeleton';

const PassportScreen = lazy(async () => ({
  default: (await import('./screens/PassportScreen')).PassportScreen,
}));
const RegionScreen = lazy(async () => ({
  default: (await import('./screens/RegionScreen')).RegionScreen,
}));

const later = (screen: ComponentType) =>
  createElement(
    Suspense,
    { fallback: createElement(Loading, { label: 'Opening your passport' }) },
    createElement(screen),
  );

export const routes: RouteObject[] = [
  { path: 'passport', element: later(PassportScreen), handle: { tab: 'stock' } },
  { path: 'passport/:regionId', element: later(RegionScreen), handle: { tab: 'stock' } },
];
