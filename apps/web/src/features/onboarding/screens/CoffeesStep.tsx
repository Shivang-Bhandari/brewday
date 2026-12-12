/*
 * Step 2, add your coffees: one row per coffee, a name (required), an age chip and a roast
 * level (light preselected, never required), with an exact roast date behind "Add exact
 * date". Next unlocks at two named coffees.
 * Nothing is saved here; the drafts stay in the reducer until step 5.
 */
import { Button } from '@brewday/ui/components/button';
import { ChipGroup } from '@brewday/ui/components/chip-group';
import { DateField } from '@brewday/ui/components/date-field';
import { IconButton } from '@brewday/ui/components/icon-button';
import { CheckIcon, CloseIcon, PlusIcon } from '@brewday/ui/components/icons';
import { useEffect, useId, useRef } from 'react';

import { DEFAULT_ROAST_LEVEL, newId, todayLocal, type RoastLevel } from '../../../contracts';
import { StepLayout } from '../components/StepLayout';
import { TextField } from '../components/TextField';
import { useOnboardingDeps } from '../hooks/deps';
import { useFlow } from '../hooks/flowContext';
import {
  canGoNext,
  MIN_COFFEES,
  namedBags,
  type AgeChoice,
  type DraftBag,
} from '../hooks/flowState';

export const AGE_OPTIONS: readonly { value: AgeChoice; label: string }[] = [
  { value: 'this_week', label: 'This week' },
  { value: 'two_weeks', label: '2 weeks' },
  { value: 'three_to_four_weeks', label: '3 to 4 weeks' },
  { value: 'older', label: 'Older' },
  { value: 'frozen', label: 'Frozen' },
];

export const ROAST_LEVEL_OPTIONS: readonly { value: RoastLevel; label: string }[] = [
  { value: 'light', label: 'Light' },
  { value: 'medium', label: 'Medium' },
  { value: 'dark', label: 'Dark' },
];

export function CoffeesStep() {
  const { now } = useOnboardingDeps();
  const { state, dispatch, moved } = useFlow();
  const hintId = useId();
  const today = todayLocal(now());
  const named = namedBags(state.draftBags).length;
  const ready = canGoNext(state);

  // When a row is added, put the cursor in its name field.
  const nameFields = useRef(new Map<string, HTMLInputElement>());
  const count = useRef(state.draftBags.length);
  useEffect(() => {
    const grew = state.draftBags.length > count.current;
    count.current = state.draftBags.length;
    if (!grew) return;
    const last = state.draftBags[state.draftBags.length - 1];
    if (last) nameFields.current.get(last.key)?.focus();
  }, [state.draftBags]);

  return (
    <StepLayout
      stepNumber={2}
      title="Add your coffees"
      intro="The bags you have at home now. A name is enough; the age helps Brewday pick."
      focusOnMount={moved}
    >
      <div className="flex flex-col gap-3">
        {state.draftBags.map((draft, index) => (
          <CoffeeRow
            key={draft.key}
            draft={draft}
            number={index + 1}
            today={today}
            canRemove={state.draftBags.length > 1}
            nameRef={(el) => {
              if (el) nameFields.current.set(draft.key, el);
              else nameFields.current.delete(draft.key);
            }}
          />
        ))}
      </div>
      <Button
        variant="secondary"
        icon={<PlusIcon size={20} />}
        onClick={() => dispatch({ type: 'ADD_BAG', key: newId() })}
      >
        Add another coffee
      </Button>
      {!ready ? (
        <p id={hintId} className="text-footnote text-text-muted">
          {named === 0
            ? `Add at least ${MIN_COFFEES} coffees to go on.`
            : `Add one more coffee to go on.`}
        </p>
      ) : null}
      <div className="mt-2 flex flex-col gap-2">
        <Button
          variant="primary"
          fullWidth
          disabled={!ready}
          aria-describedby={ready ? undefined : hintId}
          onClick={() => dispatch({ type: 'NEXT' })}
        >
          Next
        </Button>
        <Button variant="quiet" onClick={() => dispatch({ type: 'BACK' })}>
          Back
        </Button>
      </div>
    </StepLayout>
  );
}

interface CoffeeRowProps {
  draft: DraftBag;
  number: number;
  today: string;
  canRemove: boolean;
  nameRef: (el: HTMLInputElement | null) => void;
}

function CoffeeRow({ draft, number, today, canRemove, nameRef }: CoffeeRowProps) {
  const { dispatch } = useFlow();
  const legend = `Coffee ${number}`;
  const update = (patch: Partial<Omit<DraftBag, 'key' | 'savedId'>>) =>
    dispatch({ type: 'UPDATE_BAG', key: draft.key, patch });

  // "Add exact date" goes away once pressed, so focus moves on to the date field.
  const dateBox = useRef<HTMLDivElement>(null);
  const openedDate = useRef(false);
  useEffect(() => {
    if (!draft.showExactDate || !openedDate.current) return;
    openedDate.current = false;
    dateBox.current?.querySelector('input')?.focus();
  }, [draft.showExactDate]);

  if (draft.savedId !== undefined) {
    // Already saved by an earlier pass of step 5: shown, not edited here.
    return (
      <div className="flex min-h-11 items-center gap-3 rounded-md border border-border bg-surface px-4 py-3">
        <CheckIcon size={20} className="shrink-0 text-text-muted" />
        <p className="text-body text-text">
          {draft.name} <span className="text-footnote text-text-muted">(added)</span>
        </p>
      </div>
    );
  }

  return (
    <fieldset className="relative flex flex-col gap-4 rounded-md border border-border bg-surface p-4">
      <legend className="float-left min-h-11 pt-2.5 text-headline text-text">{legend}</legend>
      {canRemove ? (
        <IconButton
          variant="quiet"
          className="absolute top-2 right-2"
          label={`Remove ${draft.name.trim() || legend.toLowerCase()}`}
          icon={<CloseIcon size={20} />}
          onClick={() => dispatch({ type: 'REMOVE_BAG', key: draft.key })}
        />
      ) : null}
      <TextField
        ref={nameRef}
        label="Name"
        value={draft.name}
        required
        description="As it says on the bag, such as the farm or the blend."
        onValueChange={(name) => update({ name })}
      />
      <ChipGroup
        label="Roasted"
        options={AGE_OPTIONS}
        value={draft.age}
        onValueChange={(age) => update({ age })}
      />
      <ChipGroup
        label="Roast level"
        options={ROAST_LEVEL_OPTIONS}
        value={draft.roastLevel ?? DEFAULT_ROAST_LEVEL}
        onValueChange={(roastLevel) => update({ roastLevel })}
      />
      {draft.showExactDate ? (
        <div ref={dateBox}>
          <DateField
            label="Roast date"
            value={draft.roastDate}
            max={today}
            outOfRangeMessage="A roast date cannot be in the future."
            onValueChange={(roastDate) => update({ roastDate })}
          />
        </div>
      ) : (
        <Button
          variant="quiet"
          className="self-start"
          onClick={() => {
            openedDate.current = true;
            update({ showExactDate: true });
          }}
        >
          Add exact date
        </Button>
      )}
    </fieldset>
  );
}
