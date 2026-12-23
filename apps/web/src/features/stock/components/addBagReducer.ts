/*
 * The add-a-coffee sheet's short-lived state, as a typed reducer (wave 2 brief section 0).
 * It holds only what is being typed; the bag is written once, with addBag, on Save.
 */
import {
  DEFAULT_ROAST_LEVEL,
  type AgeChip,
  type BagStorage,
  type Id,
  type ISODate,
  type NewBagInput,
  type RoastLevel,
} from '../../../contracts';

export const DEFAULT_GRAMS = 250;

export interface AddBagState {
  name: string;
  roaster: string;
  /** Preselected to light (owner, 2026-12-12); always shown, never required. */
  roastLevel: RoastLevel;
  /** An exact roast date from the calendar (first, as it is printed on the bag), or a rough age. */
  roastBy: 'chip' | 'date';
  ageChip: AgeChip | undefined;
  roastDate: ISODate | undefined;
  storage: BagStorage;
  gramsTotal: number;
  /** Methods the person unticked. None unticked means every method suits the bag. */
  unticked: Id[];
  origin: string;
  process: string;
  sourceUrl: string;
  showMore: boolean;
  /** Set after a Save with problems, so errors show only once they matter. */
  triedToSave: boolean;
  saving: boolean;
  saveFailed: boolean;
}

export const initialAddBagState: AddBagState = {
  name: '',
  roaster: '',
  roastLevel: DEFAULT_ROAST_LEVEL,
  roastBy: 'date',
  ageChip: undefined,
  roastDate: undefined,
  storage: 'sealed',
  gramsTotal: DEFAULT_GRAMS,
  unticked: [],
  origin: '',
  process: '',
  sourceUrl: '',
  showMore: false,
  triedToSave: false,
  saving: false,
  saveFailed: false,
};

type TextKey = 'name' | 'roaster' | 'origin' | 'process' | 'sourceUrl';

export type AddBagAction =
  | { type: 'text'; field: TextKey; value: string }
  | { type: 'roast_level'; value: RoastLevel }
  | { type: 'roast_by'; value: 'chip' | 'date' }
  | { type: 'age_chip'; value: AgeChip }
  | { type: 'roast_date'; value: ISODate | undefined }
  | { type: 'storage'; value: BagStorage }
  | { type: 'grams'; value: number }
  | { type: 'method'; id: Id; checked: boolean }
  | { type: 'show_more' }
  | { type: 'save_start' }
  | { type: 'save_invalid' }
  | { type: 'save_failed' }
  /** The sheet closed: errors go, what was typed stays for next time. */
  | { type: 'closed' }
  | { type: 'reset' };

export function addBagReducer(state: AddBagState, action: AddBagAction): AddBagState {
  switch (action.type) {
    case 'text':
      return { ...state, [action.field]: action.value };
    case 'roast_level':
      return { ...state, roastLevel: action.value };
    case 'roast_by':
      return { ...state, roastBy: action.value };
    case 'age_chip':
      return { ...state, ageChip: action.value };
    case 'roast_date':
      return { ...state, roastDate: action.value };
    case 'storage':
      return { ...state, storage: action.value };
    case 'grams':
      return { ...state, gramsTotal: action.value };
    case 'method': {
      const rest = state.unticked.filter((id) => id !== action.id);
      return { ...state, unticked: action.checked ? rest : [...rest, action.id] };
    }
    case 'show_more':
      return { ...state, showMore: true };
    case 'save_start':
      return { ...state, triedToSave: true, saving: true, saveFailed: false };
    case 'save_invalid':
      return { ...state, triedToSave: true, saving: false };
    case 'save_failed':
      return { ...state, saving: false, saveFailed: true };
    case 'closed':
      return { ...state, triedToSave: false, saveFailed: false };
    case 'reset':
      return initialAddBagState;
  }
}

/** Whether anything has been typed or picked that closing the sheet should not throw away. */
export function hasDraft(state: AddBagState): boolean {
  return (Object.keys(initialAddBagState) as (keyof AddBagState)[]).some(
    (key) =>
      !['showMore', 'triedToSave', 'saving', 'saveFailed', 'roastBy'].includes(key) &&
      (key === 'unticked' ? state.unticked.length > 0 : state[key] !== initialAddBagState[key]),
  );
}

export interface AddBagErrors {
  name?: string;
  sourceUrl?: string;
  methods?: string;
}

export function validateAddBag(state: AddBagState, methodIds: readonly Id[]): AddBagErrors {
  const errors: AddBagErrors = {};
  if (state.name.trim() === '') errors.name = 'Give the coffee a name.';
  const url = state.sourceUrl.trim();
  if (url !== '' && !/^https?:\/\/\S+$/i.test(url)) {
    errors.sourceUrl = 'Start the link with https://';
  }
  if (methodIds.length > 0 && methodIds.every((id) => state.unticked.includes(id))) {
    errors.methods = 'Tick at least one method.';
  }
  return errors;
}

/** What addBag gets, and the extra fields (origin, process) set right after with updateBag. */
export function toBagInput(
  state: AddBagState,
  allMethodIds: readonly Id[],
): { input: NewBagInput; extra: { origin?: string; process?: string } } {
  const trim = (s: string) => (s.trim() === '' ? undefined : s.trim());
  const ticked = allMethodIds.filter((id) => !state.unticked.includes(id));
  const input: NewBagInput = {
    name: state.name.trim(),
    storage: state.storage,
    roastLevel: state.roastLevel,
    gramsTotal: state.gramsTotal,
    methodIds: ticked.length === allMethodIds.length ? [] : ticked,
  };
  const roaster = trim(state.roaster);
  if (roaster) input.roaster = roaster;
  const sourceUrl = trim(state.sourceUrl);
  if (sourceUrl) input.sourceUrl = sourceUrl;
  if (state.roastBy === 'date' && state.roastDate) input.roastDate = state.roastDate;
  else if (state.roastBy === 'chip' && state.ageChip) input.ageChip = state.ageChip;
  const extra: { origin?: string; process?: string } = {};
  const origin = trim(state.origin);
  if (origin) extra.origin = origin;
  const process = trim(state.process);
  if (process) extra.process = process;
  return { input, extra };
}
