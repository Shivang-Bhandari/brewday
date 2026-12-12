/**
 * Feature: onboarding, the first-time flow (wave 2 brief section 1).
 *
 * Routes, under the app shell's onboarding guard (which sends first-time users to
 * /onboarding and sends /onboarding to / once onboarding is done):
 *   /onboarding          step 1, how you brew
 *   /onboarding/coffees  step 2, add your coffees
 *   /onboarding/rank     step 3, rank them
 *   /onboarding/days     step 4, mark the hard days
 *   /onboarding/reveal   step 5, the reveal
 * One route element holds the flow's reducer; the URL follows the reducer's step.
 *
 * Contract with the app shell (apps/web/src/app):
 * - export `routes: RouteObject[]` from react-router. Paths are relative to the root.
 * - no `tab` in the handle, so the app shell hides the tab bar here.
 * - the shell adds an error boundary to every route.
 * - features never import the app or each other.
 */
import { createElement, lazy, Suspense } from 'react';
import type { RouteObject } from 'react-router';

/*
 * The flow's code loads on first visit (React.lazy), so returning users never download
 * it (wave 3 brief section 6, 200 KB budget). The service worker precaches it, so it
 * still opens offline.
 */
const OnboardingFlow = lazy(async () => ({
  default: (await import('./screens/OnboardingFlow')).OnboardingFlow,
}));

export const routes: RouteObject[] = [
  {
    path: 'onboarding/*',
    element: createElement(Suspense, { fallback: null }, createElement(OnboardingFlow)),
  },
];
