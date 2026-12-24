import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { createMemoryRouter, type RouteObject } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { PlannerService, PlanResult, Settings } from '../contracts';
import { settings6 } from '../fixtures';
import { App, routerBasename } from './App';
import type { ShellDeps } from './deps';
import { createAppRoutes } from './routes';

// Vitest runs without globals here, so Testing Library cannot unmount by itself.
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const EMPTY_PLAN: PlanResult = { slots: [], warnings: [], score: 0 };

function fakePlanner(): PlannerService & { replan: ReturnType<typeof vi.fn> } {
  return { replan: vi.fn(async () => EMPTY_PLAN) };
}

function renderApp(
  settings: Settings | undefined,
  path = '/',
  options: { features?: RouteObject[]; planner?: PlannerService; now?: () => Date } = {},
) {
  const deps: ShellDeps = {
    useSettings: () => settings,
    planner: options.planner ?? fakePlanner(),
    now: options.now ?? (() => new Date()),
  };
  const router = createMemoryRouter(
    createAppRoutes({ devKit: false, ...(options.features ? { features: options.features } : {}) }),
    { initialEntries: [path] },
  );
  render(<App deps={deps} router={router} />);
  return { router, deps };
}

const done: Settings = { ...settings6, onboardingDone: true };
const notDone: Settings = { ...settings6, onboardingDone: false };

describe('onboarding guard', () => {
  it('shows the splash while settings load', () => {
    renderApp(undefined, '/plan');
    expect(screen.getByRole('heading', { level: 1, name: 'Brewday' })).toBeTruthy();
    expect(screen.getByRole('status').textContent).toBe('Opening Brewday');
    expect(screen.queryByRole('navigation')).toBeNull();
  });

  it('sends every route to /onboarding until onboarding is done, with no tab bar', async () => {
    const { router } = renderApp(notDone, '/stock');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Welcome to Brewday' }),
    ).toBeTruthy();
    expect(router.state.location.pathname).toBe('/onboarding');
    expect(screen.queryByRole('navigation')).toBeNull();
  });

  it('sends /onboarding to Today once onboarding is done', async () => {
    const { router } = renderApp(done, '/onboarding/welcome');
    expect(await screen.findByRole('heading', { level: 1, name: 'Today' })).toBeTruthy();
    expect(router.state.location.pathname).toBe('/');
  });
});

describe('tabs and feature routes', () => {
  it.each([
    ['/', 'Today', 'Today'],
    ['/plan', 'Schedule', 'Schedule'],
    ['/stock', 'Beans', 'Beans'],
    ['/stock/00000000-0000-4000-8000-000000000001', 'Beans', 'Beans'],
    ['/passport', 'Kaapi passport', 'Beans'],
    ['/passport/coorg', 'Coorg', 'Beans'],
    ['/settings', 'Settings', 'Settings'],
  ])('%s shows the %s screen with the %s tab current', async (path, heading, tab) => {
    renderApp(done, path);
    expect(await screen.findByRole('heading', { level: 1, name: heading })).toBeTruthy();
    const nav = screen.getByRole('navigation', { name: 'Main' });
    expect(within(nav).getByRole('link', { name: tab }).getAttribute('aria-current')).toBe('page');
    expect(within(nav).getAllByRole('link')).toHaveLength(4);
  });

  it('moves between tabs and marks the new one as current', async () => {
    const { router } = renderApp(done, '/');
    const nav = await screen.findByRole('navigation', { name: 'Main' });
    fireEvent.click(within(nav).getByRole('link', { name: 'Schedule' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Schedule' })).toBeTruthy();
    expect(router.state.location.pathname).toBe('/plan');
    expect(within(nav).getByRole('link', { name: 'Schedule' }).getAttribute('aria-current')).toBe(
      'page',
    );
    expect(
      within(nav).getByRole('link', { name: 'Today' }).getAttribute('aria-current'),
    ).toBeNull();
    // Focus moves to the new screen's title for screen reader users, once its code has loaded.
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1 })),
    );
    expect(document.activeElement?.textContent).toBe('Schedule');
    // The page has a name of its own (WCAG 2.4.2).
    expect(document.title).toBe('Schedule · Brewday');
  });

  it('shows a not-found page for unknown paths', async () => {
    renderApp(done, '/nowhere');
    expect(await screen.findByRole('heading', { level: 1, name: 'Not found' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Go to Today' })).toBeTruthy();
  });
});

describe('error boundary', () => {
  it('shows a calm message and a reload button when a route throws, keeping the tab bar', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    function Broken(): never {
      throw new Error('boom');
    }
    renderApp(done, '/', {
      features: [{ index: true, element: <Broken />, handle: { tab: 'today' } }],
    });
    expect(await screen.findByText(/This screen hit a snag/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Reload' })).toBeTruthy();
    expect(screen.getByRole('navigation', { name: 'Main' })).toBeTruthy();
    spy.mockRestore();
  });

  it('catches a failing data hook at the top level', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const deps: ShellDeps = {
      useSettings: () => {
        throw new Error('Not implemented yet: data.useSettings');
      },
      planner: fakePlanner(),
      now: () => new Date(),
    };
    const router = createMemoryRouter(createAppRoutes({ devKit: false }), {
      initialEntries: ['/'],
    });
    render(<App deps={deps} router={router} />);
    expect(await screen.findByRole('button', { name: 'Reload' })).toBeTruthy();
    spy.mockRestore();
  });
});

describe('planner triggers', () => {
  it("calls replan('open') once on start", async () => {
    const planner = fakePlanner();
    renderApp(done, '/', { planner });
    await waitFor(() => expect(planner.replan).toHaveBeenCalledWith('open'));
    expect(planner.replan).toHaveBeenCalledTimes(1);
  });

  it("calls replan('day_changed') at local midnight", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: false });
    vi.setSystemTime(new Date(2026, 11, 14, 23, 59, 0));
    const planner = fakePlanner();
    renderApp(done, '/', { planner });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1_000);
    });
    expect(planner.replan.mock.calls).toEqual([['open']]);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(61_000);
    });
    expect(planner.replan.mock.calls).toEqual([['open'], ['day_changed']]);
  });

  it("calls replan('day_changed') when the page becomes visible on a new date, not the same date", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: false });
    vi.setSystemTime(new Date(2026, 11, 14, 9, 0, 0));
    const planner = fakePlanner();
    renderApp(done, '/', { planner });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10);
    });

    // Same day: no replan.
    vi.setSystemTime(new Date(2026, 11, 14, 18, 0, 0));
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
      await vi.advanceTimersByTimeAsync(10);
    });
    expect(planner.replan.mock.calls).toEqual([['open']]);

    // Next morning, phone woken without the midnight timer having fired.
    vi.setSystemTime(new Date(2026, 11, 15, 7, 0, 0));
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
      await vi.advanceTimersByTimeAsync(10);
    });
    expect(planner.replan.mock.calls).toEqual([['open'], ['day_changed']]);
  });

  it('keeps the app running when the planner fails', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const planner: PlannerService = {
      replan: () => {
        throw new Error('Not implemented yet: planner.replan');
      },
    };
    renderApp(done, '/', { planner });
    expect(await screen.findByRole('heading', { level: 1, name: 'Today' })).toBeTruthy();
    await waitFor(() => expect(spy).toHaveBeenCalled());
    spy.mockRestore();
  });
});

describe('routerBasename', () => {
  it('is / at the root and the folder without its trailing slash under one', () => {
    expect(routerBasename('/')).toBe('/');
    expect(routerBasename('/brewday/')).toBe('/brewday');
  });
});
