/*
 * Step 1, how you brew: cups a day and the usual method (one of the seeded methods, or a
 * new one with a name and minutes). Saved with updateSettings when the person presses
 * Next; a new method is saved first with upsertMethod.
 */
import { Banner } from '@brewday/ui/components/banner';
import { Button } from '@brewday/ui/components/button';
import { ChipGroup } from '@brewday/ui/components/chip-group';
import { Loaded } from '@brewday/ui/components/loaded';
import { Loading } from '@brewday/ui/components/skeleton';
import { TimeField } from '@brewday/ui/components/time-field';
import { shortTime, spokenTime } from '@brewday/ui/lib/duration';
import { useId, useState } from 'react';

import type { BrewMethod, Settings } from '../../../contracts';
import { StepLayout } from '../components/StepLayout';
import { TextField } from '../components/TextField';
import { useOnboardingDeps } from '../hooks/deps';
import { useFlow } from '../hooks/flowContext';

const CUPS = [
  { value: '1', label: '1 cup' },
  { value: '2', label: '2 cups' },
  { value: '3', label: '3 cups' },
] as const;

const NEW_METHOD = 'new';

export function BrewStep() {
  const { hooks } = useOnboardingDeps();
  const { moved } = useFlow();
  const settings = hooks.useSettings();
  const methods = hooks.useMethods();
  const both = settings && methods ? { settings, methods } : undefined;

  return (
    <StepLayout
      stepNumber={1}
      title="Welcome to Brewday"
      intro="Brewday picks which of your coffees to brew each day. First, a little about how you brew."
      focusOnMount={moved}
    >
      <Loaded value={both} fallback={<Loading />}>
        {({ settings, methods }) => <BrewForm settings={settings} methods={methods} />}
      </Loaded>
    </StepLayout>
  );
}

function BrewForm({ settings, methods }: { settings: Settings; methods: BrewMethod[] }) {
  const { commands } = useOnboardingDeps();
  const { state, dispatch } = useFlow();
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const hintId = useId();
  const { brew } = state;

  const cups = brew.cupsPerDay ?? clampCups(settings.cupsPerDay);
  const storedMethod = methods.some((m) => m.id === settings.defaultMethodId)
    ? settings.defaultMethodId
    : methods[0]?.id;
  const knownChoice =
    brew.methodId === NEW_METHOD || methods.some((m) => m.id === brew.methodId)
      ? brew.methodId
      : undefined;
  const methodChoice = knownChoice ?? storedMethod ?? NEW_METHOD;
  const addingMethod = methodChoice === NEW_METHOD;
  const newMethodValid =
    brew.newMethodName.trim() !== '' && brew.newMethodMinutes >= 1 && brew.newMethodMinutes <= 60;

  const next = async () => {
    setSaving(true);
    setFailed(false);
    try {
      let method = methods.find((m) => m.id === methodChoice);
      if (addingMethod) {
        method = await commands.upsertMethod({
          name: brew.newMethodName.trim(),
          minutes: brew.newMethodMinutes,
        });
        dispatch({ type: 'METHOD_SAVED', methodId: method.id });
      }
      if (!method) throw new Error('No brew method chosen');
      await commands.updateSettings({
        cupsPerDay: cups,
        defaultMethodId: method.id,
        defaultBrewMinutes: method.minutes,
      });
      dispatch({ type: 'NEXT' });
    } catch {
      setFailed(true);
      setSaving(false);
    }
  };

  return (
    <>
      <h2 className="font-display text-display-m text-text">How you brew</h2>
      <ChipGroup
        label="Cups a day"
        options={CUPS}
        value={String(cups) as '1' | '2' | '3'}
        onValueChange={(v) => dispatch({ type: 'SET_BREW', patch: { cupsPerDay: toCups(v) } })}
      />
      <ChipGroup
        label="Your usual method"
        options={[
          ...methods.map((m) => ({
            value: m.id,
            label: `${m.name}, ${shortTime(m.minutes)}`,
            spokenLabel: `${m.name}, ${spokenTime(m.minutes)}`,
          })),
          { value: NEW_METHOD, label: 'Another method' },
        ]}
        value={methodChoice}
        onValueChange={(v) => dispatch({ type: 'SET_BREW', patch: { methodId: v } })}
      />
      {addingMethod ? (
        <div className="flex flex-col gap-4 rounded-md border border-border bg-surface p-4">
          <TextField
            label="Method name"
            value={brew.newMethodName}
            required
            onValueChange={(v) => dispatch({ type: 'SET_BREW', patch: { newMethodName: v } })}
          />
          <TimeField
            label="Time it takes"
            minutes={brew.newMethodMinutes}
            min={1}
            max={60}
            onMinutesChange={(v) => dispatch({ type: 'SET_BREW', patch: { newMethodMinutes: v } })}
          />
        </div>
      ) : null}
      {failed ? (
        <Banner tone="warning" live>
          That did not save. Your choices are still here; try again.
        </Banner>
      ) : null}
      {addingMethod && !newMethodValid ? (
        <p id={hintId} className="text-footnote text-text-muted">
          Give the method a name to go on.
        </p>
      ) : null}
      <Button
        variant="primary"
        fullWidth
        disabled={saving || (addingMethod && !newMethodValid)}
        aria-describedby={addingMethod && !newMethodValid ? hintId : undefined}
        onClick={() => void next()}
      >
        Next
      </Button>
    </>
  );
}

function clampCups(n: number): 1 | 2 | 3 {
  return n <= 1 ? 1 : n >= 3 ? 3 : 2;
}

function toCups(value: string): 1 | 2 | 3 {
  return clampCups(Number(value));
}
