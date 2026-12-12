import { TabBar } from '@brewday/ui/components/tab-bar';
import { useEffect, useRef } from 'react';
import { Navigate, Outlet, useLocation, useMatches } from 'react-router';

import { useShellDeps } from './deps';
import { guard } from './guard';
import { Splash } from './Splash';
import { isTabKey, RouterTabLink, TABS } from './tabs';

/** The tab of the deepest matched route whose handle names one, if any. */
function useActiveTab() {
  const matches = useMatches();
  for (let i = matches.length - 1; i >= 0; i--) {
    const handle = matches[i]?.handle as { tab?: unknown } | undefined;
    if (isTabKey(handle?.tab)) return handle.tab;
  }
  return undefined;
}

/**
 * Layout for every app route: the onboarding guard, the screen, and the tab bar.
 * The tab bar shows only on routes whose handle names a tab, so onboarding has none.
 */
export function RootLayout() {
  const { useSettings } = useShellDeps();
  const settings = useSettings();
  const { pathname } = useLocation();
  const activeTab = useActiveTab();
  const main = useRef<HTMLElement>(null);
  const firstPath = useRef(pathname);

  // After navigating, move focus to the new screen so screen readers start there.
  useEffect(() => {
    if (pathname === firstPath.current) return;
    firstPath.current = pathname;
    main.current?.focus({ preventScroll: true });
  }, [pathname]);

  const result = guard(settings, pathname);
  if (result.kind === 'splash') return <Splash />;
  if (result.kind === 'redirect') return <Navigate to={result.to} replace />;

  const showTabs = activeTab !== undefined;
  return (
    <>
      <main
        ref={main}
        tabIndex={-1}
        className={
          showTabs
            ? 'mx-auto min-h-dvh max-w-lg px-4 pb-[calc(env(safe-area-inset-bottom)+88px)] outline-none'
            : 'mx-auto min-h-dvh max-w-lg px-4 pb-8 outline-none'
        }
      >
        <Outlet />
      </main>
      {showTabs ? (
        <TabBar
          linkComponent={RouterTabLink}
          items={TABS.map((tab) => ({ ...tab, active: tab.key === activeTab }))}
        />
      ) : null}
    </>
  );
}
