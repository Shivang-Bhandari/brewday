/**
 * Feature: rotation (wave 2, package 7). The Schedule screen at /plan: the rotation of
 * bags in rank order with reordering, and the week planner.
 *
 * Contract with the app shell (apps/web/src/app):
 * - export `routes: RouteObject[]` from react-router. Paths are relative to the root ("plan",
 *   not "/plan"); use `index: true` for "/".
 * - put the route's tab in `handle: { tab: 'today' | 'plan' | 'stock' | 'settings' }`. The shell
 *   shows the tab bar, with that tab active, only on routes that name a tab.
 * - the shell adds an error boundary to every route.
 * - features never import the app or each other.
 */
import { createElement, lazy, Suspense } from 'react';
import type { RouteObject } from 'react-router';

/*
 * The screen's code loads on first visit (React.lazy), so it is not in the first-load
 * bundle (wave 3 brief section 6, 200 KB budget). The service worker precaches it, so it
 * still opens offline. Tests render PlanScreen directly (see testing/harness.tsx).
 */
const PlanScreen = lazy(async () => ({
  default: (await import('./screens/PlanScreen')).PlanScreen,
}));

export const routes: RouteObject[] = [
  {
    path: 'plan',
    element: createElement(Suspense, { fallback: null }, createElement(PlanScreen)),
    handle: { tab: 'plan' },
  },
];
