/**
 * Feature: today (wave 2, package 6). The Today screen at "/" with the swap sheet.
 *
 * Contract with the app shell (apps/web/src/app):
 * - export `routes: RouteObject[]` from react-router. Paths are relative to the root; this
 *   feature's one route is the index route ("/").
 * - the route's tab is in `handle: { tab: 'today' }`, so the shell shows the tab bar.
 * - the shell adds an error boundary to every route.
 * - features never import the app or each other.
 */
import { createElement } from 'react';
import type { RouteObject } from 'react-router';

import { TodayScreen } from './screens/TodayScreen';

export const routes: RouteObject[] = [
  { index: true, element: createElement(TodayScreen), handle: { tab: 'today' } },
];
