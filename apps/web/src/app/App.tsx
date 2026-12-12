import { ToastProvider } from '@brewday/ui/components/toast';
import { useMemo } from 'react';
import { createBrowserRouter, RouterProvider, type createMemoryRouter } from 'react-router';

import { data, planner } from '../data';
import { usePlannerTriggers } from './dayChange';
import { ShellDepsContext, type ShellDeps } from './deps';
import { createAppRoutes } from './routes';

const defaultDeps: ShellDeps = {
  useSettings: data.useSettings,
  planner,
  now: () => new Date(),
};

type AppRouter = ReturnType<typeof createBrowserRouter> | ReturnType<typeof createMemoryRouter>;

export interface AppProps {
  /** Data hooks, planner and clock. Defaults to the real data layer. */
  deps?: ShellDeps;
  /** Defaults to a browser router over createAppRoutes(). Tests pass a memory router. */
  router?: AppRouter;
}

function PlannerTriggers({ deps }: { deps: ShellDeps }) {
  usePlannerTriggers(deps.planner, deps.now);
  return null;
}

/** The app shell: providers, planner triggers and the router. */
export function App({ deps = defaultDeps, router }: AppProps) {
  const appRouter = useMemo(() => router ?? createBrowserRouter(createAppRoutes()), [router]);
  return (
    <ShellDepsContext.Provider value={deps}>
      <PlannerTriggers deps={deps} />
      <ToastProvider>
        <RouterProvider router={appRouter} />
      </ToastProvider>
    </ShellDepsContext.Provider>
  );
}
