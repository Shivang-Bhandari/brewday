/*
 * Schedule (/plan): the rotation on top (where each bag stands, reorder), the week
 * planner below (how each day looks, what is planned, locks).
 * Every hook's value goes through <Loaded>, so nothing shows an empty state while data loads.
 */
import { Banner } from '@brewday/ui/components/banner';
import { Button } from '@brewday/ui/components/button';
import { EmptyState } from '@brewday/ui/components/empty-state';
import { Loaded } from '@brewday/ui/components/loaded';
import { PageHeader } from '@brewday/ui/components/page-header';
import { Loading, Skeleton } from '@brewday/ui/components/skeleton';
import { useCallback, useState } from 'react';
import { Link } from 'react-router';

import { todayLocal } from '../../../contracts';
import type { ISODate, Settings } from '../../../contracts';
import { RotationList } from '../components/RotationList';
import { WeekPlanner, type DayPatch } from '../components/WeekPlanner';
import { dayLabel, SAVE_FAILED_TEXT } from '../components/words';
import { useRotationDeps } from '../hooks/deps';

/** Runs a command and reports whether it failed, so the screen can say so calmly. */
function useSaveState() {
  const [failed, setFailed] = useState(false);
  const run = useCallback(async (command: () => Promise<void>) => {
    try {
      await command();
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);
  return { failed, run };
}

export function PlanScreen() {
  const { hooks, commands, now } = useRotationDeps();
  const today = todayLocal(now());
  const settings = hooks.useSettings();
  const save = useSaveState();

  return (
    <>
      <PageHeader title="Schedule" eyebrow={dayLabel(today)} />
      <div className="flex flex-col gap-8 pb-6">
        {save.failed ? (
          <Banner tone="warning" live>
            {SAVE_FAILED_TEXT}
          </Banner>
        ) : null}
        <RotationSection today={today} onSaveRanks={commands.setRanks} />
        <Loaded value={settings} fallback={<SectionLoading label="Loading your week" />}>
          {(s) => (
            <WeekSection
              today={today}
              settings={s}
              onDayChange={(date, patch) => void save.run(() => commands.setDayPlan(date, patch))}
              onLockChange={(date, slot, locked) =>
                void save.run(() => commands.setLock(date, slot, locked))
              }
            />
          )}
        </Loaded>
      </div>
    </>
  );
}

function SectionLoading({ label }: { label: string }) {
  return (
    <Loading label={label}>
      <Skeleton className="h-6 w-2/5" />
      <Skeleton className="h-20 rounded-lg" />
      <Skeleton className="h-20 rounded-lg" />
    </Loading>
  );
}

function RotationSection({
  today,
  onSaveRanks,
}: {
  today: ISODate;
  onSaveRanks: (orderedIds: string[]) => Promise<void>;
}) {
  const { hooks } = useRotationDeps();
  const states = hooks.useBagStates();
  const warnings = hooks.useWarnings();
  const loaded = states && warnings ? { states, warnings } : undefined;
  return (
    <Loaded value={loaded} fallback={<SectionLoading label="Loading your coffees" />}>
      {({ states: s, warnings: w }) =>
        s.length === 0 ? (
          <EmptyState
            message="No coffees in your rotation yet."
            action={
              <Button asChild>
                <Link to="/stock">Add a coffee</Link>
              </Button>
            }
          />
        ) : (
          <RotationList states={s} warnings={w} today={today} onSaveRanks={onSaveRanks} />
        )
      }
    </Loaded>
  );
}

interface WeekSectionProps {
  today: ISODate;
  settings: Settings;
  onDayChange: (date: ISODate, patch: DayPatch) => void;
  onLockChange: (date: ISODate, slot: number, locked: boolean) => void;
}

function WeekSection({ today, settings, onDayChange, onLockChange }: WeekSectionProps) {
  const { hooks } = useRotationDeps();
  const days = hooks.useDayPlans(today, settings.planDays);
  const assignments = hooks.useAssignments(today, settings.planDays);
  const bags = hooks.useBags();
  const methods = hooks.useMethods();
  const warnings = hooks.useWarnings();
  const loaded =
    days && assignments && bags && methods && warnings
      ? { days, assignments, bags, methods, warnings }
      : undefined;
  return (
    <Loaded value={loaded} fallback={<SectionLoading label="Loading your week" />}>
      {(v) => (
        <WeekPlanner
          days={v.days}
          assignments={v.assignments}
          bags={new Map(v.bags.map((b) => [b.id, b]))}
          methods={new Map(v.methods.map((m) => [m.id, m]))}
          warnings={v.warnings}
          cupsPerDay={settings.cupsPerDay}
          onDayChange={onDayChange}
          onLockChange={onLockChange}
        />
      )}
    </Loaded>
  );
}
