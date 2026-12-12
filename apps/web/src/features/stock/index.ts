/**
 * Feature: stock (wave 2, package 8). The Beans tab: the stock list and one bag's page.
 *
 * Contract with the app shell (apps/web/src/app):
 * - export `routes: RouteObject[]` from react-router. Paths are relative to the root.
 * - the route's tab is in `handle: { tab }`; the shell shows the tab bar on routes that name one.
 * - the shell adds an error boundary to every route.
 * - features never import the app or each other.
 */
import { createElement } from 'react';
import type { RouteObject } from 'react-router';

import { BagDetailScreen } from './screens/BagDetailScreen';
import { StockScreen } from './screens/StockScreen';

export const routes: RouteObject[] = [
  { path: 'stock', element: createElement(StockScreen), handle: { tab: 'stock' } },
  { path: 'stock/:bagId', element: createElement(BagDetailScreen), handle: { tab: 'stock' } },
];
