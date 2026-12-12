/*
 * Step 4, mark the hard days: switch on the days ahead that look heavy (saved later as
 * busyness 5 and important). "Show my week" and "Skip" both run step 5's writes; if any
 * write fails, the person stays here with a retry banner and every draft kept.
 */
import { Banner } from '@brewday/ui/components/banner';
import { Button } from '@brewday/ui/components/button';
import { Loaded } from '@brewday/ui/components/loaded';
import { Loading } from '@brewday/ui/components/skeleton';
import { Toggle } from '@brewday/ui/components/toggle';
import { useState } from 'react';

import { addDays, todayLocal } from '../../../contracts';
import type { Bag, ISODate, Settings } from '../../../contracts';
import { StepLayout } from '../components/StepLayout';
import { commitOnboarding } from '../hooks/commit';
import { useOnboardingDeps } from '../hooks/deps';
import { useFlow } from '../hooks/flowContext';
import type { OnboardingState } from '../hooks/flowState';
import { dayLabel } from '../hooks/wording';

const ACTIVE: Bag['status'][] = ['resting', 'in_rotation'];

export function DaysStep() {
  const { hooks } = useOnboardingDeps();
  const { moved } = useFlow();
  const settings = hooks.useSettings();
  const bags = hooks.useBags({ status: ACTIVE });
  const both = settings && bags ? { settings, bags } : undefined;

  return (
    <StepLayout
      stepNumber={4}
      title="Mark the hard days"
      intro="Switch on the days ahead that look heavy, and Brewday will plan with them in mind."
      focusOnMount={moved}
    >
      <Loaded value={both} fallback={<Loading />}>
        {({ settings, bags }) => <DaysForm settings={settings} bags={bags} />}
      </Loaded>
    </StepLayout>
  );
}

function DaysForm({ settings, bags }: { settings: Settings; bags: Bag[] }) {
  const deps = useOnboardingDeps();
  const { state, dispatch } = useFlow();
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);

  const today = todayLocal(deps.now());
  const days: ISODate[] = Array.from({ length: settings.planDays }, (_, i) => addDays(today, i));

  const finish = async (withState: OnboardingState) => {
    setSaving(true);
    setFailed(false);
    const mine = new Set(withState.draftBags.flatMap((b) => (b.savedId ? [b.savedId] : [])));
    try {
      await commitOnboarding({
        state: withState,
        commands: deps.commands,
        planner: deps.planner,
        otherActiveBagIds: [...bags]
          .sort((a, b) => a.rank - b.rank)
          .map((b) => b.id)
          .filter((id) => !mine.has(id)),
        window: days,
        onBagSaved: (key, savedId) => dispatch({ type: 'BAG_SAVED', key, savedId }),
        onHardDaysSaved: (dates) => dispatch({ type: 'HARD_DAYS_SAVED', dates }),
      });
      dispatch({ type: 'COMMITTED' });
    } catch {
      setFailed(true);
      setSaving(false);
    }
  };

  return (
    <>
      <div
        role="group"
        aria-label="Days ahead"
        className="divide-y divide-border rounded-md border border-border bg-surface px-4"
      >
        {days.map((date, i) => (
          <Toggle
            key={date}
            label={i === 0 ? `Today, ${dayLabel(date)}` : dayLabel(date)}
            checked={state.hardDays.includes(date)}
            disabled={saving}
            onCheckedChange={() => dispatch({ type: 'TOGGLE_HARD_DAY', date })}
          />
        ))}
      </div>
      {failed ? (
        <Banner
          tone="warning"
          live
          action={
            <Button variant="secondary" disabled={saving} onClick={() => void finish(state)}>
              Try again
            </Button>
          }
        >
          Your week could not be saved just now. Everything you entered is still here.
        </Banner>
      ) : null}
      {saving ? (
        <p role="status" className="text-footnote text-text-muted">
          Planning your week…
        </p>
      ) : null}
      <div className="mt-2 flex flex-col gap-2">
        <Button variant="primary" fullWidth disabled={saving} onClick={() => void finish(state)}>
          Show my week
        </Button>
        <Button
          variant="quiet"
          disabled={saving}
          onClick={() => {
            const cleared: OnboardingState = { ...state, hardDays: [] };
            dispatch({ type: 'CLEAR_HARD_DAYS' });
            void finish(cleared);
          }}
        >
          Skip
        </Button>
        <Button variant="quiet" disabled={saving} onClick={() => dispatch({ type: 'BACK' })}>
          Back
        </Button>
      </div>
    </>
  );
}
