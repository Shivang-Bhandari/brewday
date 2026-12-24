/**
 * Feature: stock (wave 2, package 8). The Beans tab: the stock list and one bag's page.
 *
 * Contract with the app shell (apps/web/src/app):
 * - export `routes: RouteObject[]` from react-router. Paths are relative to the root.
 * - the route's tab is in `handle: { tab }`; the shell shows the tab bar on routes that name one.
 * - the shell adds an error boundary to every route.
 * - features never import the app or each other.
 */
import { createElement, Fragment, lazy, Suspense } from 'react';
import type { RouteObject } from 'react-router';

import { PageHeader } from '@brewday/ui/components/page-header';
import { Loading } from '@brewday/ui/components/skeleton';

import { StockScreen } from './screens/StockScreen';

/*
 * One bag's page loads on first visit, to keep the first download inside its 200 KB budget
 * (wave 3 brief section 6). The service worker precaches it, so it still opens offline.
 */
const BagDetailScreen = lazy(async () => ({
  default: (await import('./screens/BagDetailScreen')).BagDetailScreen,
}));
const opening = createElement(
  Fragment,
  null,
  createElement(PageHeader, { title: 'Beans' }),
  createElement(Loading, { label: 'Loading this coffee' }),
);

export const routes: RouteObject[] = [
  { path: 'stock', element: createElement(StockScreen), handle: { tab: 'stock' } },
  {
    path: 'stock/:bagId',
    element: createElement(Suspense, { fallback: opening }, createElement(BagDetailScreen)),
    handle: { tab: 'stock' },
  },
];
