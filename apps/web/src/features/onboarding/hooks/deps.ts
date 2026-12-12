/**
 * What the first-time flow needs from outside: the data hooks and commands, the planner,
 * a clock, the session storage and a platform check. Screens read them from context so
 * tests can pass a fresh database, a fixed clock and a storage of their own.
 */
import { createContext, createElement, useContext, type ReactNode } from 'react';

import type { DataCommands, DataHooks, PlannerService } from '../../../contracts';
import { data, planner } from '../../../data';
import type { FlowStorage } from './flowState';
import { isIosSafariInBrowser } from './platform';

export interface OnboardingDeps {
  hooks: Pick<
    DataHooks,
    'useSettings' | 'useMethods' | 'useBags' | 'useAssignments' | 'useWarnings'
  >;
  commands: Pick<
    DataCommands,
    | 'addBag'
    | 'setRanks'
    | 'setDayPlan'
    | 'updateSettings'
    | 'upsertMethod'
    | 'requestPersistentStorage'
  >;
  planner: Pick<PlannerService, 'replan'>;
  now: () => Date;
  storage: FlowStorage | undefined;
  /** True on iPhone or iPad in Safari when Brewday is not installed to the Home Screen. */
  isIosBrowser: () => boolean;
}

function sessionStorageOrNone(): FlowStorage | undefined {
  try {
    return typeof window === 'undefined' ? undefined : window.sessionStorage;
  } catch {
    return undefined;
  }
}

export const defaultOnboardingDeps: OnboardingDeps = {
  hooks: data,
  commands: data,
  planner,
  now: () => new Date(),
  storage: sessionStorageOrNone(),
  isIosBrowser: () => (typeof navigator === 'undefined' ? false : isIosSafariInBrowser(navigator)),
};

const OnboardingDepsContext = createContext<OnboardingDeps>(defaultOnboardingDeps);

export function OnboardingDepsProvider({
  deps,
  children,
}: {
  deps: OnboardingDeps;
  children: ReactNode;
}) {
  return createElement(OnboardingDepsContext.Provider, { value: deps }, children);
}

export function useOnboardingDeps(): OnboardingDeps {
  return useContext(OnboardingDepsContext);
}
