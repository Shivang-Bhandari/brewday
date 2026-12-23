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
 * Focuses the screen's h1. Some screens load their code or data first, so until the title is
 * there (or when it is replaced once the data arrives) focus waits on <main>. Focus the person
 * has moved somewhere else is left alone. Returns the clean-up.
 */
function focusTitle(main: HTMLElement): () => void {
  let title: HTMLElement | null = null;
  const tryTitle = () => {
    const next = main.querySelector('h1');
    if (!next || next === title) return;
    title = next;
    next.tabIndex = -1;
    next.focus({ preventScroll: true });
  };
  tryTitle();
  if (!title) main.focus({ preventScroll: true });
  const observer = new MutationObserver(() => {
    const active = document.activeElement;
    if (active === main || active === document.body) tryTitle();
  });
  observer.observe(main, { childList: true, subtree: true });
  return () => observer.disconnect();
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

  // After navigating, move focus to the new screen's title so screen readers say where they are.
  useEffect(() => {
    if (pathname === firstPath.current) return;
    firstPath.current = pathname;
    if (main.current) return focusTitle(main.current);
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
