/*
 * Step 5, the reveal: the first pick in large type with its method and reason, the week
 * below (one reason per pick, from Assignment.reason), planner warnings worded for a
 * first look, and on iPhone in Safari a card about adding Brewday to the Home Screen.
 * Every write already happened when the person left step 4. "Start" sets onboardingDone;
 * the app shell's guard then opens Today.
 */
import { Banner } from '@brewday/ui/components/banner';
import { BrewCard } from '@brewday/ui/components/brew-card';
import { Button } from '@brewday/ui/components/button';
import { Card } from '@brewday/ui/components/card';
import { ListGroup, ListRow } from '@brewday/ui/components/list-row';
import { Loaded } from '@brewday/ui/components/loaded';
import { Loading } from '@brewday/ui/components/skeleton';
import { Tile } from '@brewday/ui/components/tile';
import { useEffect, useId, useState } from 'react';
import { useNavigate } from 'react-router';

import { addDays, todayLocal } from '../../../contracts';
import type {
  Assignment,
  Bag,
  BrewMethod,
  ISODate,
  PlanWarning,
  Settings,
} from '../../../contracts';
import { StepLayout } from '../components/StepLayout';
import { useOnboardingDeps } from '../hooks/deps';
import { useFlow } from '../hooks/flowContext';
import { clearState } from '../hooks/flowState';
import { dayLabel, warningMessages, weekdayShort } from '../hooks/wording';

/** Before this local hour the first pick shown is today's; from it on, tomorrow's. */
export const REVEAL_CUTOFF_HOUR = 12;

interface RevealInput {
  settings: Settings;
  assignments: Assignment[];
  methods: BrewMethod[];
  bags: Bag[];
  warnings: PlanWarning[];
}

export function RevealStep() {
  const { hooks } = useOnboardingDeps();
  const { moved } = useFlow();
  const settings = hooks.useSettings();
  return (
    <StepLayout title="Your first pick" focusOnMount={moved}>
      <Loaded value={settings} fallback={<Loading label="Loading your week" />}>
        {(s) => <RevealData settings={s} />}
      </Loaded>
    </StepLayout>
  );
}

/** Reads the week once settings are known, so the window is planDays long from the start. */
function RevealData({ settings }: { settings: Settings }) {
  const { hooks, now } = useOnboardingDeps();
  const today = todayLocal(now());
  const assignments = hooks.useAssignments(today, settings.planDays);
  const methods = hooks.useMethods();
  const bags = hooks.useBags();
  const warnings = hooks.useWarnings();
  const all: RevealInput | undefined =
    assignments && methods && bags && warnings
      ? { settings, assignments, methods, bags, warnings }
      : undefined;
  return (
    <Loaded value={all} fallback={<Loading label="Loading your week" />}>
      {(data) => <Reveal data={data} today={today} />}
    </Loaded>
  );
}

function Reveal({ data, today }: { data: RevealInput; today: ISODate }) {
  const deps = useOnboardingDeps();
  const { dispatch } = useFlow();
  const navigate = useNavigate();
  const [finishing, setFinishing] = useState(false);
  const [failed, setFailed] = useState(false);
  const { settings, assignments, methods, bags, warnings } = data;

  const beforeCutoff = deps.now().getHours() < REVEAL_CUTOFF_HOUR;
  const firstDay = beforeCutoff ? today : addDays(today, 1);
  const bagName = new Map(bags.map((b) => [b.id, b.name]));
  const methodName = new Map(methods.map((m) => [m.id, m.name]));
  const sorted = [...assignments].sort((a, b) => a.date.localeCompare(b.date) || a.slot - b.slot);
  const first = sorted.find((a) => a.date === firstDay);
  const messages = warningMessages(warnings, bags);
  const showHomeScreenCard = deps.isIosBrowser();

  // Once the setting is saved the shell's guard opens Today; this covers a slow guard.
  useEffect(() => {
    if (finishing && settings.onboardingDone) void navigate('/', { replace: true });
  }, [finishing, settings.onboardingDone, navigate]);

  const start = async () => {
    setFinishing(true);
    setFailed(false);
    try {
      await deps.commands.updateSettings({ onboardingDone: true });
      clearState(deps.storage);
    } catch {
      setFinishing(false);
      setFailed(true);
    }
  };

  return (
    <>
      {first ? (
        <BrewCard
          eyebrow={`${beforeCutoff ? 'Today' : 'Tomorrow'} · ${methodName.get(first.methodId) ?? ''}`}
          title={bagName.get(first.bagId) ?? 'A coffee'}
          details={first.reason}
        />
      ) : (
        <Card>
          <p className="text-body text-text">
            Nothing is planned for {beforeCutoff ? 'today' : 'tomorrow'} yet.
          </p>
        </Card>
      )}

      {messages.map((m) => (
        <Banner
          key={m.key}
          tone={m.offerMore ? 'info' : 'warning'}
          action={
            m.offerMore ? (
              <Button variant="secondary" onClick={() => dispatch({ type: 'REOPEN' })}>
                Add another coffee
              </Button>
            ) : undefined
          }
        >
          {m.text}
        </Banner>
      ))}

      <ListGroup label="Your week">
        {sorted.map((a) => (
          <ListRow
            key={a.id}
            leading={
              <Tile
                tone={a.date === firstDay ? 'accent' : 'chip'}
                accessibleLabel={dayLabel(a.date)}
              >
                {weekdayShort(a.date)}
              </Tile>
            }
            title={
              settings.cupsPerDay > 1
                ? `Cup ${a.slot + 1}: ${bagName.get(a.bagId) ?? 'A coffee'}`
                : (bagName.get(a.bagId) ?? 'A coffee')
            }
            subtitle={`${methodName.get(a.methodId) ?? ''} · ${a.reason}`}
          />
        ))}
      </ListGroup>
      {sorted.length === 0 ? (
        <p className="text-body text-text-muted">The week is still empty.</p>
      ) : null}

      {showHomeScreenCard ? <HomeScreenCard /> : null}

      {failed ? (
        <Banner tone="warning" live>
          That did not save. Your week is ready; try Start again.
        </Banner>
      ) : null}
      <Button variant="primary" fullWidth disabled={finishing} onClick={() => void start()}>
        Start
      </Button>
    </>
  );
}

function HomeScreenCard() {
  const titleId = useId();
  return (
    <Card asChild>
      <section aria-labelledby={titleId}>
        <h2 id={titleId} className="text-headline text-text">
          Keep your coffees on this device
        </h2>
        <p className="mt-1 text-subhead text-text">
          Add Brewday to your Home Screen so Safari doesn&apos;t clear your coffees after a week
          away.
        </p>
        <ol className="mt-2 list-decimal pl-5 text-subhead text-text">
          <li>Tap the Share button.</li>
          <li>Choose Add to Home Screen.</li>
        </ol>
      </section>
    </Card>
  );
}
