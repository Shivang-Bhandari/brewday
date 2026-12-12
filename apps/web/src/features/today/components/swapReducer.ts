/*
 * The swap sheet's two steps: choose a bag, then (optionally) say why.
 * Holds only ids and the chosen reason, never database rows.
 */
import type { Id, SwapReason } from '../../../contracts';

export type SwapState =
  { step: 'choose' } | { step: 'reason'; bagId: Id; reason: SwapReason | undefined };

export type SwapAction =
  | { type: 'CHOOSE'; bagId: Id }
  | { type: 'SET_REASON'; reason: SwapReason }
  | { type: 'BACK' }
  | { type: 'RESET' };

export const initialSwapState: SwapState = { step: 'choose' };

export function swapReducer(state: SwapState, action: SwapAction): SwapState {
  switch (action.type) {
    case 'CHOOSE':
      return { step: 'reason', bagId: action.bagId, reason: undefined };
    case 'SET_REASON':
      return state.step === 'reason' ? { ...state, reason: action.reason } : state;
    case 'BACK':
    case 'RESET':
      return initialSwapState;
  }
}
