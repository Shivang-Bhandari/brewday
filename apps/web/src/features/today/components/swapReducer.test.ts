import { describe, expect, it } from 'vitest';

import { initialSwapState, swapReducer } from './swapReducer';

describe('swapReducer', () => {
  it('goes from choose to reason with no reason picked', () => {
    expect(swapReducer(initialSwapState, { type: 'CHOOSE', bagId: 'b1' })).toEqual({
      step: 'reason',
      bagId: 'b1',
      reason: undefined,
    });
  });

  it('sets a reason only on the reason step', () => {
    const reason = swapReducer(initialSwapState, { type: 'CHOOSE', bagId: 'b1' });
    expect(swapReducer(reason, { type: 'SET_REASON', reason: 'mood' })).toEqual({
      step: 'reason',
      bagId: 'b1',
      reason: 'mood',
    });
    expect(swapReducer(initialSwapState, { type: 'SET_REASON', reason: 'mood' })).toBe(
      initialSwapState,
    );
  });

  it('BACK and RESET return to choose', () => {
    const reason = swapReducer(initialSwapState, { type: 'CHOOSE', bagId: 'b1' });
    expect(swapReducer(reason, { type: 'BACK' })).toEqual({ step: 'choose' });
    expect(swapReducer(reason, { type: 'RESET' })).toEqual({ step: 'choose' });
  });
});
