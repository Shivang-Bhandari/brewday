/**
 * Feature: settings (wave 2, package 8). The Settings tab.
 *
 * Contract with the app shell (apps/web/src/app):
 * - export `routes: RouteObject[]` from react-router. Paths are relative to the root.
 * - the route's tab is in `handle: { tab }`; the shell shows the tab bar on routes that name one.
 * - the shell adds an error boundary to every route.
 * - features never import the app or each other.
 */
import { createElement } from 'react';
import type { RouteObject } from 'react-router';

import { SettingsScreen } from './screens/SettingsScreen';

export const routes: RouteObject[] = [
  { path: 'settings', element: createElement(SettingsScreen), handle: { tab: 'settings' } },
];
