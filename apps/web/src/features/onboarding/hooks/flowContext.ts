/** The flow's reducer state and dispatch, shared by the five step screens. */
import { createContext, useContext, type Dispatch } from 'react';

import type { OnboardingAction, OnboardingState } from './flowState';

export interface FlowContextValue {
  state: OnboardingState;
  dispatch: Dispatch<OnboardingAction>;
  /** True after the first step change, so a step's title takes focus when it shows. */
  moved: boolean;
}

export const FlowContext = createContext<FlowContextValue | null>(null);

export function useFlow(): FlowContextValue {
  const value = useContext(FlowContext);
  if (!value) throw new Error('useFlow must be used inside the onboarding flow');
  return value;
}
