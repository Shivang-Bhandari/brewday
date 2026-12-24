import { describe, expect, it } from 'vitest';

import { MemoryStorage } from '../testing/harness';
import { toNewBag } from './commit';
import {
  canGoNext,
  clearState,
  initialState,
  loadState,
  onboardingReducer as reduce,
  saveState,
  STORAGE_KEY,
  type OnboardingState,
} from './flowState';

const start = (): OnboardingState => initialState(['a', 'b']);

function named(state: OnboardingState, names: string[]): OnboardingState {
  return names.reduce(
    (s, name, i) => reduce(s, { type: 'UPDATE_BAG', key: s.draftBags[i]!.key, patch: { name } }),
    state,
  );
}

describe('onboardingReducer', () => {
  it('walks the steps with NEXT and BACK and marks that the step moved', () => {
    let s = start();
    expect(s.step).toBe('brew');
    s = reduce(s, { type: 'NEXT' });
    expect(s).toMatchObject({ step: 'coffees', moved: true });
    s = reduce(s, { type: 'BACK' });
    expect(s.step).toBe('brew');
    expect(reduce(s, { type: 'BACK' })).toBe(s);
  });

  it('goes from step 2 to step 4 and back when there is one coffee, with nothing to rank', () => {
    let s = named(reduce(start(), { type: 'NEXT' }), ['Kenya AA', '']);
    s = reduce(s, { type: 'NEXT' });
    expect(s.step).toBe('days');
    expect(reduce(s, { type: 'BACK' }).step).toBe('coffees');
  });

  it('leaves step 2 only with a named coffee, dropping blank rows and trimming names', () => {
    let s = reduce(start(), { type: 'NEXT' });
    expect(canGoNext(s)).toBe(false);
    expect(reduce(s, { type: 'NEXT' })).toBe(s);
    s = reduce(s, { type: 'ADD_BAG', key: 'c' });
    s = named(s, ['  Kenya AA ', '', 'Huila']);
    expect(canGoNext(s)).toBe(true);
    s = reduce(s, { type: 'NEXT' });
    expect(s.step).toBe('rank');
    expect(s.draftBags.map((b) => b.name)).toEqual(['Kenya AA', 'Huila']);
  });

  it('does not leave step 4 on NEXT: only COMMITTED moves to the reveal', () => {
    const s: OnboardingState = { ...start(), step: 'days' };
    expect(reduce(s, { type: 'NEXT' })).toBe(s);
    expect(reduce(s, { type: 'COMMITTED' })).toMatchObject({ step: 'reveal', committed: true });
    expect(canGoNext({ ...s, step: 'reveal' })).toBe(false);
  });

  it('GO_TO goes only back, and never out of the reveal', () => {
    const s: OnboardingState = { ...start(), step: 'days' };
    expect(reduce(s, { type: 'GO_TO', step: 'coffees' }).step).toBe('coffees');
    expect(reduce(s, { type: 'GO_TO', step: 'reveal' })).toBe(s);
    const done = reduce(s, { type: 'COMMITTED' });
    expect(reduce(done, { type: 'GO_TO', step: 'brew' })).toBe(done);
    expect(reduce(done, { type: 'BACK' })).toBe(done);
  });

  it('REORDER takes only a full order of the drafts', () => {
    const s = start();
    expect(
      reduce(s, { type: 'REORDER', orderedKeys: ['b', 'a'] }).draftBags.map((b) => b.key),
    ).toEqual(['b', 'a']);
    expect(reduce(s, { type: 'REORDER', orderedKeys: ['b'] })).toBe(s);
    expect(reduce(s, { type: 'REORDER', orderedKeys: ['b', 'b'] })).toBe(s);
    expect(reduce(s, { type: 'REORDER', orderedKeys: ['b', 'x'] })).toBe(s);
  });

  it('keeps saved drafts: no edits, no removal; REOPEN returns to step 2', () => {
    let s = named(start(), ['Kenya AA', 'Huila']);
    s = reduce(s, { type: 'BAG_SAVED', key: 'a', savedId: 'bag-1' });
    expect(
      reduce(s, { type: 'UPDATE_BAG', key: 'a', patch: { name: 'X' } }).draftBags[0]?.name,
    ).toBe('Kenya AA');
    expect(reduce(s, { type: 'REMOVE_BAG', key: 'a' }).draftBags).toHaveLength(2);
    expect(reduce(s, { type: 'REMOVE_BAG', key: 'b' }).draftBags).toHaveLength(1);
    s = reduce({ ...s, step: 'days' }, { type: 'COMMITTED' });
    expect(reduce(s, { type: 'REOPEN' })).toMatchObject({ step: 'coffees', committed: false });
  });

  it('toggles hard days in date order and records the ones written', () => {
    let s = start();
    s = reduce(s, { type: 'TOGGLE_HARD_DAY', date: '2026-12-17' });
    s = reduce(s, { type: 'TOGGLE_HARD_DAY', date: '2026-12-15' });
    expect(s.hardDays).toEqual(['2026-12-15', '2026-12-17']);
    s = reduce(s, { type: 'TOGGLE_HARD_DAY', date: '2026-12-17' });
    expect(s.hardDays).toEqual(['2026-12-15']);
    s = reduce(s, { type: 'HARD_DAYS_SAVED', dates: ['2026-12-15'] });
    expect(s.savedHardDays).toEqual(['2026-12-15']);
    expect(reduce(s, { type: 'CLEAR_HARD_DAYS' }).hardDays).toEqual([]);
  });

  it('SET_BREW and METHOD_SAVED update the step 1 draft', () => {
    let s = reduce(start(), {
      type: 'SET_BREW',
      patch: { methodId: 'new', newMethodName: 'Moka' },
    });
    expect(s.brew).toMatchObject({ methodId: 'new', newMethodName: 'Moka' });
    s = reduce(s, { type: 'METHOD_SAVED', methodId: 'm-9' });
    expect(s.brew).toMatchObject({ methodId: 'm-9', newMethodName: '' });
  });
});

describe('session storage', () => {
  it('round-trips the state and drops the moved flag', () => {
    const storage = new MemoryStorage();
    const s = reduce(named(start(), ['Kenya AA', 'Huila']), { type: 'NEXT' });
    saveState(storage, s);
    expect(loadState(storage)).toEqual({ ...s, moved: false });
    clearState(storage);
    expect(loadState(storage)).toBeUndefined();
  });

  it('still loads a flow saved before roast level existed', () => {
    const storage = new MemoryStorage();
    const old = { key: 'k', name: 'Kenya', showExactDate: false };
    storage.setItem(STORAGE_KEY, JSON.stringify({ ...start(), draftBags: [old] }));
    expect(loadState(storage)?.draftBags[0]).toEqual(old);
  });

  it('ignores a missing, broken or foreign value, and storage that throws', () => {
    const storage = new MemoryStorage();
    expect(loadState(undefined)).toBeUndefined();
    storage.setItem(STORAGE_KEY, '{not json');
    expect(loadState(storage)).toBeUndefined();
    storage.setItem(STORAGE_KEY, JSON.stringify({ ...start(), step: 'elsewhere' }));
    expect(loadState(storage)).toBeUndefined();
    storage.setItem(STORAGE_KEY, JSON.stringify({ ...start(), draftBags: [{ key: 1 }] }));
    expect(loadState(storage)).toBeUndefined();
    const badRoast = { key: 'k', name: 'Kenya', showExactDate: false, roastLevel: 'blonde' };
    storage.setItem(STORAGE_KEY, JSON.stringify({ ...start(), draftBags: [badRoast] }));
    expect(loadState(storage)).toBeUndefined();
    const throwing = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('full');
      },
      removeItem: () => {
        throw new Error('blocked');
      },
    };
    expect(loadState(throwing)).toBeUndefined();
    expect(() => saveState(throwing, start())).not.toThrow();
    expect(() => clearState(throwing)).not.toThrow();
  });
});

describe('toNewBag', () => {
  it('maps the age chips, the frozen chip and an exact date', () => {
    const base = { key: 'k', showExactDate: false };
    expect(toNewBag({ ...base, name: ' Kenya ', age: 'two_weeks' })).toEqual({
      name: 'Kenya',
      roastLevel: 'light',
      storage: 'sealed',
      ageChip: 'two_weeks',
    });
    expect(toNewBag({ ...base, name: 'Huila', age: 'frozen' })).toEqual({
      name: 'Huila',
      roastLevel: 'light',
      storage: 'frozen',
      ageChip: 'unknown',
    });
    expect(toNewBag({ ...base, name: 'Huila', age: 'older', roastDate: '2026-11-01' })).toEqual({
      name: 'Huila',
      roastLevel: 'light',
      storage: 'sealed',
      roastDate: '2026-11-01',
    });
    expect(toNewBag({ ...base, name: 'Sidamo' })).toEqual({
      name: 'Sidamo',
      roastLevel: 'light',
      storage: 'sealed',
      ageChip: 'unknown',
    });
  });

  it('passes the roast level picked, and light when a saved flow has none', () => {
    const base = { key: 'k', name: 'Kenya', showExactDate: false };
    expect(toNewBag({ ...base, roastLevel: 'dark' }).roastLevel).toBe('dark');
    expect(toNewBag(base).roastLevel).toBe('light');
  });
});
