/*
 * The add-a-coffee sheet's short-lived state, as a typed reducer (wave 2 brief section 0).
 * It holds only what is being typed; the bag is written once, with addBag, on Save.
 */
import {
  DEFAULT_ROAST_LEVEL,
  type AgeChip,
  type Bag,
  type BagRegion,
  type BagStorage,
  type Id,
  type ISODate,
  type NewBagInput,
  type RoastLevel,
} from '../../../contracts';
import { placeFromText } from '../../../core';
import type { NO_REGION } from './growWords';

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
  /** What the person chose. Undefined until they touch the field; see grownPlace(). */
  region: BagRegion | typeof NO_REGION | undefined;
  estate: string | undefined;
  harvestYear: number | undefined;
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
  region: undefined,
  estate: undefined,
  harvestYear: undefined,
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
  | { type: 'region'; value: string }
  | { type: 'estate'; value: string }
  | { type: 'harvest'; value: number | undefined }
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
    case 'region':
      return { ...state, region: action.value as BagRegion | typeof NO_REGION };
    case 'estate':
      return { ...state, estate: action.value };
    case 'harvest':
      return { ...state, harvestYear: action.value };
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

/**
 * The region and estate as the form shows them: what the person chose, or, while they have
 * not touched the field, what the coffee's name says. `fromName` is true when the shown
 * region is the app's reading of the name.
 */
export function grownPlace(state: AddBagState): {
  region: BagRegion | undefined;
  estate: string;
  fromName: boolean;
} {
  const guess = placeFromText(`${state.estate ?? ''} | ${state.name}`);
  const touched = state.region !== undefined;
  const region = touched ? state.region || undefined : guess?.region;
  // The name's estate belongs to the guessed region, so it goes when another is chosen.
  const guessedEstate = guess && guess.region === region ? (guess.estate ?? '') : '';
  return {
    region,
    estate: state.estate ?? guessedEstate,
    fromName: !touched && guess !== undefined,
  };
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

/** What addBag gets, and the extra fields NewBagInput lacks, set right after with updateBag. */
export type BagExtra = Partial<
  Pick<Bag, 'origin' | 'process' | 'region' | 'estate' | 'harvestYear'>
>;

export function toBagInput(
  state: AddBagState,
  allMethodIds: readonly Id[],
): { input: NewBagInput; extra: BagExtra } {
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
  const extra: BagExtra = {};
  const grown = grownPlace(state);
  if (grown.region) extra.region = grown.region;
  // Estate and crop are asked only for an Indian region, so they are saved only with one.
  if (grown.region && grown.region !== 'elsewhere') {
    const estate = trim(grown.estate);
    if (estate) extra.estate = estate;
    if (state.harvestYear !== undefined) extra.harvestYear = state.harvestYear;
  }
  const origin = trim(state.origin);
  if (origin) extra.origin = origin;
  const process = trim(state.process);
  if (process) extra.process = process;
  return { input, extra };
}
