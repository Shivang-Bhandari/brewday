/**
 * The first-time flow's short-lived state (wave 2 brief 1.2): which step the person is on
 * and what they have typed so far. It holds drafts only, never database rows; a draft
 * remembers the id of the bag it became once step 5 saved it, so a retry never adds a
 * bag twice.
 *
 * The state is saved to sessionStorage after every action, so a reload mid-flow resumes
 * on the same step with nothing typed lost.
 */
import {
  DEFAULT_ROAST_LEVEL,
  type AgeChip,
  type Id,
  type ISODate,
  type RoastLevel,
} from '../../../contracts';

export const STEPS = ['brew', 'coffees', 'rank', 'days', 'reveal'] as const;
export type Step = (typeof STEPS)[number];

/** The age chips of step 2. 'frozen' is not an age: it saves the bag with storage 'frozen'. */
export type AgeChoice = Exclude<AgeChip, 'unknown'> | 'frozen';

export interface DraftBag {
  /** Client-side key for the row; not a database id. */
  key: string;
  name: string;
  age?: AgeChoice;
  /** Preselected to light (owner, 2026-12-12). Optional so a flow saved before it still loads. */
  roastLevel?: RoastLevel;
  /** Exact roast date, shown only after "Add exact date". */
  roastDate?: ISODate;
  showExactDate: boolean;
  /** Id of the bag step 5 saved from this draft. Saved drafts are read-only. */
  savedId?: Id;
}

export interface BrewDraft {
  /** Unset until the person picks; the screen shows the stored setting meanwhile. */
  cupsPerDay?: 1 | 2 | 3;
  /** A method id, 'new' to add one, or unset to keep the stored default. */
  methodId?: Id | 'new';
  newMethodName: string;
  newMethodMinutes: number;
}

export interface OnboardingState {
  step: Step;
  brew: BrewDraft;
  draftBags: DraftBag[];
  /** Dates the person marked as heavy in step 4. */
  hardDays: ISODate[];
  /** Hard days already written by step 5, so a second pass can undo the ones unmarked. */
  savedHardDays: ISODate[];
  /** True once step 5's writes have all succeeded. */
  committed: boolean;
  /**
   * True once the step has changed in this page's life, so a step's title takes focus
   * when it shows. Not resumed after a reload.
   */
  moved?: boolean;
}

export type OnboardingAction =
  | { type: 'NEXT' }
  | { type: 'BACK' }
  | { type: 'GO_TO'; step: Step }
  | { type: 'SET_BREW'; patch: Partial<BrewDraft> }
  | { type: 'METHOD_SAVED'; methodId: Id }
  | { type: 'ADD_BAG'; key: string }
  | { type: 'REMOVE_BAG'; key: string }
  | { type: 'UPDATE_BAG'; key: string; patch: Partial<Omit<DraftBag, 'key' | 'savedId'>> }
  | { type: 'REORDER'; orderedKeys: string[] }
  | { type: 'TOGGLE_HARD_DAY'; date: ISODate }
  | { type: 'CLEAR_HARD_DAYS' }
  | { type: 'BAG_SAVED'; key: string; savedId: Id }
  | { type: 'HARD_DAYS_SAVED'; dates: ISODate[] }
  | { type: 'COMMITTED' }
  | { type: 'REOPEN' };

/** Coffees needed before step 2's Next unlocks (owner, 2026-12-24: one is enough). */
export const MIN_COFFEES = 1;

export const DEFAULT_NEW_METHOD_MINUTES = 5;

export function emptyDraft(key: string): DraftBag {
  return { key, name: '', roastLevel: DEFAULT_ROAST_LEVEL, showExactDate: false };
}

export function initialState(keys: readonly [string, string]): OnboardingState {
  return {
    step: 'brew',
    brew: { newMethodName: '', newMethodMinutes: DEFAULT_NEW_METHOD_MINUTES },
    draftBags: keys.map(emptyDraft),
    hardDays: [],
    savedHardDays: [],
    committed: false,
  };
}

export function stepIndex(step: Step): number {
  return STEPS.indexOf(step);
}

export function namedBags(bags: readonly DraftBag[]): DraftBag[] {
  return bags.filter((b) => b.name.trim() !== '');
}

/** Whether Next on the current step may go on. Step 5's Next is the commit itself. */
export function canGoNext(state: OnboardingState): boolean {
  if (state.step === 'coffees') return namedBags(state.draftBags).length >= MIN_COFFEES;
  return state.step !== 'reveal';
}

/** With one coffee there is nothing to rank, so step 3 is passed over both ways. */
function ranks(bags: readonly DraftBag[]): boolean {
  return bags.length > 1;
}

function nextStep(step: Step): Step {
  return STEPS[Math.min(stepIndex(step) + 1, STEPS.length - 1)] ?? step;
}

function prevStep(step: Step): Step {
  return STEPS[Math.max(stepIndex(step) - 1, 0)] ?? step;
}

export function onboardingReducer(
  state: OnboardingState,
  action: OnboardingAction,
): OnboardingState {
  const next = reduce(state, action);
  return next.step !== state.step && !next.moved ? { ...next, moved: true } : next;
}

function reduce(state: OnboardingState, action: OnboardingAction): OnboardingState {
  switch (action.type) {
    case 'NEXT': {
      // Step 4 moves on only through COMMITTED, after every write succeeded.
      if (!canGoNext(state) || state.step === 'days') return state;
      if (state.step === 'coffees') {
        // Blank rows are dropped and names trimmed when leaving the step.
        const draftBags = namedBags(state.draftBags).map((b) => ({ ...b, name: b.name.trim() }));
        return { ...state, step: ranks(draftBags) ? 'rank' : 'days', draftBags };
      }
      return { ...state, step: nextStep(state.step) };
    }
    case 'BACK':
      if (state.committed || state.step === 'brew') return state;
      if (state.step === 'days' && !ranks(state.draftBags)) return { ...state, step: 'coffees' };
      return { ...state, step: prevStep(state.step) };
    case 'GO_TO':
      // Only back to an earlier step, never past what the person has done, never out of the reveal.
      if (state.committed || stepIndex(action.step) >= stepIndex(state.step)) return state;
      return { ...state, step: action.step };
    case 'SET_BREW':
      return { ...state, brew: { ...state.brew, ...action.patch } };
    case 'METHOD_SAVED':
      return {
        ...state,
        brew: {
          ...state.brew,
          methodId: action.methodId,
          newMethodName: '',
          newMethodMinutes: DEFAULT_NEW_METHOD_MINUTES,
        },
      };
    case 'ADD_BAG':
      return { ...state, draftBags: [...state.draftBags, emptyDraft(action.key)] };
    case 'REMOVE_BAG':
      return {
        ...state,
        draftBags: state.draftBags.filter((b) => b.key !== action.key || b.savedId !== undefined),
      };
    case 'UPDATE_BAG':
      return {
        ...state,
        draftBags: state.draftBags.map((b) =>
          b.key === action.key && b.savedId === undefined ? { ...b, ...action.patch } : b,
        ),
      };
    case 'REORDER': {
      const byKey = new Map(state.draftBags.map((b) => [b.key, b]));
      const ordered = action.orderedKeys.flatMap((k) => {
        const bag = byKey.get(k);
        return bag ? [bag] : [];
      });
      // Ignore an order that does not name every draft exactly once.
      if (
        ordered.length !== state.draftBags.length ||
        new Set(action.orderedKeys).size !== ordered.length
      ) {
        return state;
      }
      return { ...state, draftBags: ordered };
    }
    case 'TOGGLE_HARD_DAY':
      return {
        ...state,
        hardDays: state.hardDays.includes(action.date)
          ? state.hardDays.filter((d) => d !== action.date)
          : [...state.hardDays, action.date].sort(),
      };
    case 'CLEAR_HARD_DAYS':
      return { ...state, hardDays: [] };
    case 'BAG_SAVED':
      return {
        ...state,
        draftBags: state.draftBags.map((b) =>
          b.key === action.key ? { ...b, savedId: action.savedId } : b,
        ),
      };
    case 'HARD_DAYS_SAVED':
      return { ...state, savedHardDays: [...action.dates] };
    case 'COMMITTED':
      return { ...state, step: 'reveal', committed: true };
    case 'REOPEN':
      // From the reveal, back to step 2 to add more coffees; saved bags stay as they are.
      return { ...state, step: 'coffees', committed: false };
  }
}

/* ---------- sessionStorage ---------- */

export const STORAGE_KEY = 'brewday.onboarding.v1';

export type FlowStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((v) => typeof v === 'string');
}

function isDraftBag(value: unknown): value is DraftBag {
  return (
    isRecord(value) &&
    typeof value.key === 'string' &&
    typeof value.name === 'string' &&
    typeof value.showExactDate === 'boolean' &&
    (value.roastLevel === undefined ||
      value.roastLevel === 'light' ||
      value.roastLevel === 'medium' ||
      value.roastLevel === 'dark')
  );
}

/** Reads a saved state, or undefined if there is none or it does not look like one. */
export function loadState(storage: FlowStorage | undefined): OnboardingState | undefined {
  try {
    const raw = storage?.getItem(STORAGE_KEY);
    if (!raw) return undefined;
    const value: unknown = JSON.parse(raw);
    if (
      !isRecord(value) ||
      typeof value.step !== 'string' ||
      !(STEPS as readonly string[]).includes(value.step) ||
      !isRecord(value.brew) ||
      !Array.isArray(value.draftBags) ||
      !value.draftBags.every(isDraftBag) ||
      !isStringArray(value.hardDays) ||
      !isStringArray(value.savedHardDays) ||
      typeof value.committed !== 'boolean'
    ) {
      return undefined;
    }
    return { ...(value as unknown as OnboardingState), moved: false };
  } catch {
    return undefined;
  }
}

/** Saves the state. A full or blocked storage only costs the resume, so errors are ignored. */
export function saveState(storage: FlowStorage | undefined, state: OnboardingState): void {
  try {
    storage?.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Private browsing or a full quota: the flow still works, it just cannot resume.
  }
}

export function clearState(storage: FlowStorage | undefined): void {
  try {
    storage?.removeItem(STORAGE_KEY);
  } catch {
    // As above.
  }
}
