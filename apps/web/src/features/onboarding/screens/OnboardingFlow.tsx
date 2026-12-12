/*
 * The first-time flow (wave 2 brief section 1): five steps, one URL each under
 * /onboarding, driven by one typed reducer that is saved to sessionStorage after every
 * action. The reducer is the source of truth; the URL follows it. The browser's Back
 * button moves to an earlier step; a typed URL can never skip ahead.
 *
 * Step 1 lives at /onboarding itself, because the app shell's guard sends first-time
 * users there.
 */
import { useEffect, useMemo, useReducer, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router';

import { newId } from '../../../contracts';
import { useOnboardingDeps } from '../hooks/deps';
import { FlowContext } from '../hooks/flowContext';
import {
  initialState,
  loadState,
  onboardingReducer,
  saveState,
  stepIndex,
  STEPS,
  type Step,
} from '../hooks/flowState';
import { BrewStep } from './BrewStep';
import { CoffeesStep } from './CoffeesStep';
import { DaysStep } from './DaysStep';
import { RankStep } from './RankStep';
import { RevealStep } from './RevealStep';

export const ONBOARDING_BASE = '/onboarding';

export function pathForStep(step: Step): string {
  return step === 'brew' ? ONBOARDING_BASE : `${ONBOARDING_BASE}/${step}`;
}

/** The step a pathname shows, or undefined for an unknown path under /onboarding. */
export function stepForPath(pathname: string): Step | undefined {
  const rest = pathname.replace(/\/+$/, '').slice(ONBOARDING_BASE.length).replace(/^\//, '');
  if (rest === '') return 'brew';
  return (STEPS as readonly string[]).includes(rest) ? (rest as Step) : undefined;
}

const SCREENS: Record<Step, () => React.JSX.Element> = {
  brew: BrewStep,
  coffees: CoffeesStep,
  rank: RankStep,
  days: DaysStep,
  reveal: RevealStep,
};

export function OnboardingFlow() {
  const { storage } = useOnboardingDeps();
  const [state, dispatch] = useReducer(
    onboardingReducer,
    storage,
    (s) => loadState(s) ?? initialState([newId(), newId()]),
  );
  const { pathname } = useLocation();
  const navigate = useNavigate();

  // Save after every action, so a reload resumes here.
  useEffect(() => {
    saveState(storage, state);
  }, [storage, state]);

  // Keep the URL and the reducer in step.
  const synced = useRef<{ step: Step; path: Step | undefined } | null>(null);
  const pathStep = stepForPath(pathname);
  useEffect(() => {
    const last = synced.current;
    synced.current = { step: state.step, path: pathStep };
    if (pathStep === state.step) return;
    if (last === null || last.step !== state.step) {
      // The reducer moved (or the flow just opened): the URL follows.
      void navigate(pathForStep(state.step), { replace: last === null });
      return;
    }
    // The URL moved (browser Back, or a typed address).
    if (pathStep !== undefined && !state.committed && stepIndex(pathStep) < stepIndex(state.step)) {
      dispatch({ type: 'GO_TO', step: pathStep });
    } else {
      void navigate(pathForStep(state.step), { replace: true });
    }
  }, [pathStep, state.step, state.committed, navigate]);

  const value = useMemo(() => ({ state, dispatch, moved: state.moved === true }), [state]);
  const Screen = SCREENS[state.step];
  return (
    <FlowContext.Provider value={value}>
      <Screen key={state.step} />
    </FlowContext.Provider>
  );
}
