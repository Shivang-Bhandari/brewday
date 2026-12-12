/**
 * Feature: stock. Wave 1 placeholder: one screen saying "Coming in wave 2".
 * Wave 2 replaces this file with the real routes; nothing else needs to change.
 *
 * Contract with the app shell (apps/web/src/app):
 * - export `routes: RouteObject[]` from react-router. Paths are relative to the root ("plan",
 *   not "/plan"); use `index: true` for "/".
 * - put the route's tab in `handle: { tab: 'today' | 'plan' | 'stock' | 'settings' }`. The shell
 *   shows the tab bar, with that tab active, only on routes that name a tab.
 * - the shell adds an error boundary to every route.
 * - features never import the app or each other.
 */
import { EmptyState } from '@brewday/ui/components/empty-state';
import { PageHeader } from '@brewday/ui/components/page-header';
import { createElement, Fragment } from 'react';
import type { RouteObject } from 'react-router';

function Placeholder() {
  return createElement(
    Fragment,
    null,
    createElement(PageHeader, { title: 'Beans' }),
    createElement(EmptyState, { message: 'Coming in wave 2.' }),
  );
}

export const routes: RouteObject[] = [
  { path: 'stock', element: createElement(Placeholder), handle: { tab: 'stock' } },
  { path: 'stock/:bagId', element: createElement(Placeholder), handle: { tab: 'stock' } },
];
