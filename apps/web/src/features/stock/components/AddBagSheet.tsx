/*
 * Add a coffee (wave 2 brief section 4.2): a sheet with a typed reducer. Only the name is
 * needed. Saves with addBag; origin, process and where it was grown, which NewBagInput
 * does not take, are set straight after with updateBag.
 */
import { useEffect, useReducer, useRef, useState, type RefObject } from 'react';

import { Banner } from '@brewday/ui/components/banner';
import { Button } from '@brewday/ui/components/button';
import { ChipGroup } from '@brewday/ui/components/chip-group';
import { DateField } from '@brewday/ui/components/date-field';
import { Loaded } from '@brewday/ui/components/loaded';
import { Loading } from '@brewday/ui/components/skeleton';
import { NumberField } from '@brewday/ui/components/number-field';
import { Sheet } from '@brewday/ui/components/sheet';

import { todayLocal, type Bag, type BrewMethod } from '../../../contracts';
import { useStockDeps } from '../hooks/stockDeps';
import {
  addBagReducer,
  hasDraft,
  initialAddBagState,
  toBagInput,
  validateAddBag,
  type AddBagErrors,
  type AddBagState,
  type AddBagAction,
} from './addBagReducer';
import { COFFEE_LOOKUP_ENABLED } from './flags';
import { GrownFields } from './GrownFields';
import { MethodChecklist } from './MethodChecklist';
import { TextField } from './TextField';
import { AGE_OPTIONS, ROAST_LEVEL_OPTIONS, STORAGE_OPTIONS } from './words';

export interface AddBagSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Called once the bag is saved. */
  onAdded: (bag: Bag) => void;
  /** Show the phase 2 "Fill details from the web" row. Default: the feature flag (off). */
  lookupEnabled?: boolean;
}

export function AddBagSheet({
  open,
  onOpenChange,
  onAdded,
  lookupEnabled = COFFEE_LOOKUP_ENABLED,
}: AddBagSheetProps) {
  const { useMethods, addBag, updateBag, now } = useStockDeps();
  const methods = useMethods();
  const [state, dispatch] = useReducer(addBagReducer, initialAddBagState);
  const nameRef = useRef<HTMLInputElement>(null);
  const urlRef = useRef<HTMLInputElement>(null);

  const allIds = (methods ?? []).map((m) => m.id);
  const errors = state.triedToSave ? validateAddBag(state, allIds) : {};

  // Closing keeps what was typed: a stray tap outside or a swipe must not lose it. "Start
  // again" clears it.
  // The note about a kept draft is decided as the sheet opens, so it never flashes on closing.
  const [resumed, setResumed] = useState(false);
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setResumed(hasDraft(state));
  }
  const close = (next: boolean) => {
    if (!next) dispatch({ type: 'closed' });
    onOpenChange(next);
  };
  const startAgain = () => {
    dispatch({ type: 'reset' });
    setResumed(false);
    nameRef.current?.focus();
  };

  const save = async () => {
    if (state.saving || !methods) return;
    const problems = validateAddBag(state, allIds);
    if (Object.keys(problems).length > 0) {
      dispatch({ type: 'save_invalid' });
      if (problems.name) nameRef.current?.focus();
      else if (problems.sourceUrl) urlRef.current?.focus();
      return;
    }
    dispatch({ type: 'save_start' });
    try {
      const { input, extra } = toBagInput(state, allIds);
      const bag = await addBag(input);
      if (Object.keys(extra).length > 0) await updateBag(bag.id, extra);
      dispatch({ type: 'reset' });
      setResumed(false);
      onOpenChange(false);
      onAdded(bag);
    } catch {
      dispatch({ type: 'save_failed' });
    }
  };

  return (
    <Sheet
      title="Add a coffee"
      description="Only the name is needed. You can fill in the rest later."
      open={open}
      onOpenChange={close}
      footer={
        <Button variant="primary" fullWidth onClick={() => void save()} disabled={state.saving}>
          {state.saving ? 'Saving' : 'Save coffee'}
        </Button>
      }
    >
      <Loaded value={methods} fallback={<Loading />}>
        {(methods) => (
          <AddBagForm
            state={state}
            dispatch={dispatch}
            errors={errors}
            methods={methods}
            today={todayLocal(now())}
            lookupEnabled={lookupEnabled}
            nameRef={nameRef}
            urlRef={urlRef}
            onStartAgain={resumed ? startAgain : undefined}
          />
        )}
      </Loaded>
    </Sheet>
  );
}

interface AddBagFormProps {
  state: AddBagState;
  dispatch: (action: AddBagAction) => void;
  errors: AddBagErrors;
  methods: BrewMethod[];
  today: string;
  lookupEnabled: boolean;
  nameRef: RefObject<HTMLInputElement | null>;
  urlRef: RefObject<HTMLInputElement | null>;
  /** Set when the sheet reopened with an unfinished coffee in it. */
  onStartAgain?: () => void;
}

function AddBagForm({
  state,
  dispatch,
  errors,
  methods,
  today,
  lookupEnabled,
  nameRef,
  urlRef,
  onStartAgain,
}: AddBagFormProps) {
  const ticked = new Set(methods.map((m) => m.id).filter((id) => !state.unticked.includes(id)));
  const originRef = useRef<HTMLInputElement>(null);
  const showMore = state.showMore;
  // Once the optional fields open, focus moves to the first of them.
  useEffect(() => {
    if (showMore) originRef.current?.focus();
  }, [showMore]);
  return (
    <div className="flex flex-col gap-5 pb-2">
      {state.saveFailed ? (
        <Banner tone="warning" live>
          The coffee was not saved. Please try again.
        </Banner>
      ) : null}

      {onStartAgain ? (
        <Banner
          action={
            <Button variant="secondary" onClick={onStartAgain}>
              Start again
            </Button>
          }
        >
          This is the coffee you had not saved yet.
        </Banner>
      ) : null}

      {lookupEnabled ? (
        // Phase 2: the coffee details lookup fills this sheet from the web. Not built yet.
        <Button variant="secondary" disabled fullWidth>
          Fill details from the web
        </Button>
      ) : null}

      <TextField
        ref={nameRef}
        label="Name"
        required
        autoComplete="off"
        value={state.name}
        onValueChange={(value) => dispatch({ type: 'text', field: 'name', value })}
        error={errors.name}
      />
      <TextField
        label="Roaster"
        autoComplete="off"
        value={state.roaster}
        onValueChange={(value) => dispatch({ type: 'text', field: 'roaster', value })}
      />
      <ChipGroup
        label="Roast level"
        options={ROAST_LEVEL_OPTIONS}
        value={state.roastLevel}
        onValueChange={(value) => dispatch({ type: 'roast_level', value })}
      />
      <GrownFields state={state} dispatch={dispatch} today={today} />

      <div>
        {state.roastBy === 'chip' ? (
          <ChipGroup
            label="How long ago was it roasted?"
            options={AGE_OPTIONS}
            value={state.ageChip}
            onValueChange={(value) => dispatch({ type: 'age_chip', value })}
          />
        ) : (
          <DateField
            label="Roast date"
            value={state.roastDate}
            max={today}
            outOfRangeMessage="The roast date cannot be after today."
            onValueChange={(value) => dispatch({ type: 'roast_date', value })}
          />
        )}
        {/* One button whose label flips, so focus stays on it when the field above changes. */}
        <Button
          variant="quiet"
          className="mt-1 px-1"
          onClick={() =>
            dispatch({ type: 'roast_by', value: state.roastBy === 'chip' ? 'date' : 'chip' })
          }
        >
          {state.roastBy === 'chip' ? 'Use the exact roast date' : 'Pick a rough age instead'}
        </Button>
      </div>

      <ChipGroup
        label="Storage"
        options={STORAGE_OPTIONS}
        value={state.storage}
        onValueChange={(value) => dispatch({ type: 'storage', value })}
      />

      <NumberField
        label="Grams in the bag"
        value={state.gramsTotal}
        onValueChange={(value) => dispatch({ type: 'grams', value })}
        min={1}
        max={5000}
        step={10}
        unit="g"
        unitLabel="grams"
      />

      <MethodChecklist
        methods={methods}
        checked={ticked}
        onToggle={(id, checked) => dispatch({ type: 'method', id, checked })}
        error={errors.methods}
      />

      {state.showMore ? (
        <>
          <TextField
            ref={originRef}
            label="Origin"
            autoComplete="off"
            value={state.origin}
            onValueChange={(value) => dispatch({ type: 'text', field: 'origin', value })}
          />
          <TextField
            label="Process"
            autoComplete="off"
            value={state.process}
            onValueChange={(value) => dispatch({ type: 'text', field: 'process', value })}
          />
          <TextField
            ref={urlRef}
            label="Link to the coffee's page"
            type="url"
            inputMode="url"
            autoComplete="off"
            value={state.sourceUrl}
            onValueChange={(value) => dispatch({ type: 'text', field: 'sourceUrl', value })}
            error={errors.sourceUrl}
          />
        </>
      ) : (
        <Button
          variant="quiet"
          className="self-start px-1"
          onClick={() => dispatch({ type: 'show_more' })}
        >
          Add origin, process or a link
        </Button>
      )}
    </div>
  );
}
