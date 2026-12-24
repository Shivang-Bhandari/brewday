/*
 * The week planner: one row per day from today (settings.planDays). A row shows what is
 * planned: how the day is set in one line, then each cup with its reason and a lock button,
 * so the whole week can be read at a glance. "Change" opens the day's controls (how busy it
 * is, whether it is important, the minutes there are to brew); every change is saved at once
 * (no Save button). Days the person never set look lighter and say "Default".
 */
import { Button } from '@brewday/ui/components/button';
import { Duration } from '@brewday/ui/components/duration';
import { IconButton } from '@brewday/ui/components/icon-button';
import { AlertIcon, ChevronDownIcon, ChevronUpIcon } from '@brewday/ui/components/icons';
import { busynessOptions, Segmented } from '@brewday/ui/components/segmented';
import { TimeField } from '@brewday/ui/components/time-field';
import { Toggle } from '@brewday/ui/components/toggle';
import { cn } from '@brewday/ui/lib/utils';
import { useId, useState } from 'react';

import type {
  Assignment,
  Bag,
  BrewMethod,
  DayPlan,
  Id,
  ISODate,
  PlanWarning,
} from '../../../contracts';
import { LockIcon } from './LockIcon';
import {
  dayLabel,
  dayLoad,
  noTimeText,
  NOT_PLANNED_TEXT,
  RUNS_OUT_TEXT,
  SKIP_TEXT,
  weekdayOf,
} from './words';

export type DayPatch = Partial<Pick<DayPlan, 'busyness' | 'important' | 'brewMinutes'>>;

export interface WeekPlannerProps {
  days: readonly DayPlan[];
  assignments: readonly Assignment[];
  bags: ReadonlyMap<Id, Bag>;
  methods: ReadonlyMap<Id, BrewMethod>;
  warnings: readonly PlanWarning[];
  cupsPerDay: number;
  /** A day whose controls start open, such as today when Today's "Change today" was used. */
  openDate?: ISODate;
  onDayChange: (date: ISODate, patch: DayPatch) => void;
  onLockChange: (date: ISODate, slot: number, locked: boolean) => void;
}

/** Brew minutes a person can set for a day. */
export const MIN_BREW_MINUTES = 1;
export const MAX_BREW_MINUTES = 60;

export function WeekPlanner({
  days,
  assignments,
  bags,
  methods,
  warnings,
  cupsPerDay,
  openDate,
  onDayChange,
  onLockChange,
}: WeekPlannerProps) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-3">
      <div>
        <h2 id={headingId} className="text-title-s text-text">
          This week
        </h2>
        <p className="text-subhead text-text-muted">{SKIP_TEXT}</p>
      </div>
      <ol aria-labelledby={headingId} className="flex flex-col gap-3">
        {days.map((day) => (
          <DayRow
            key={day.date}
            day={day}
            assignments={assignments.filter((a) => a.date === day.date)}
            bags={bags}
            methods={methods}
            warnings={warnings}
            cupsPerDay={cupsPerDay}
            startOpen={day.date === openDate}
            onDayChange={onDayChange}
            onLockChange={onLockChange}
          />
        ))}
      </ol>
    </section>
  );
}

interface DayRowProps extends Omit<WeekPlannerProps, 'days' | 'assignments' | 'openDate'> {
  day: DayPlan;
  startOpen: boolean;
  assignments: readonly Assignment[];
}

function DayRow({
  day,
  assignments,
  bags,
  methods,
  warnings,
  cupsPerDay,
  startOpen,
  onDayChange,
  onLockChange,
}: DayRowProps) {
  const headingId = useId();
  const controlsId = useId();
  const [open, setOpen] = useState(startOpen);
  const weekday = weekdayOf(day.date);
  const manual = day.source === 'manual';
  const slots = Array.from({ length: cupsPerDay }, (_, slot) => slot);

  return (
    <li>
      <div
        role="group"
        aria-labelledby={headingId}
        data-source={day.source}
        className={cn(
          'flex flex-col gap-3 rounded-lg border p-4',
          manual ? 'border-border bg-surface' : 'border-dashed border-border bg-transparent',
        )}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 id={headingId} className="text-headline text-text">
              {dayLabel(day.date)}
            </h3>
            <p className="text-footnote text-text-muted">
              {dayLoad(day)}, <Duration minutes={day.brewMinutes} /> to brew ·{' '}
              <span>{manual ? 'Set by you' : 'Default'}</span>
            </p>
          </div>
          <Button
            variant="secondary"
            aria-expanded={open}
            aria-controls={controlsId}
            aria-label={`Change ${weekday}`}
            icon={open ? <ChevronUpIcon size={18} /> : <ChevronDownIcon size={18} />}
            onClick={() => setOpen((o) => !o)}
          >
            Change
          </Button>
        </div>

        <div id={controlsId} hidden={!open} className="flex flex-col gap-3 [&[hidden]]:hidden">
          {open ? (
            <>
              <Segmented
                label={`How busy is ${weekday}?`}
                hideLabel
                options={busynessOptions}
                value={`${day.busyness}` as const}
                onValueChange={(value) =>
                  onDayChange(day.date, { busyness: Number(value) as DayPlan['busyness'] })
                }
              />
              <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
                <Toggle
                  label="Important day"
                  checked={day.important}
                  onCheckedChange={(important) => onDayChange(day.date, { important })}
                  className="min-w-40 flex-1"
                />
                <TimeField
                  label="Brew time"
                  min={MIN_BREW_MINUTES}
                  max={MAX_BREW_MINUTES}
                  minutes={day.brewMinutes}
                  onMinutesChange={(brewMinutes) => onDayChange(day.date, { brewMinutes })}
                />
              </div>
            </>
          ) : null}
        </div>

        <ul className="flex flex-col gap-2 border-t border-border pt-3">
          {slots.map((slot) => (
            <PlannedCup
              key={slot}
              day={day}
              slot={slot}
              showCupNumber={cupsPerDay > 1}
              assignment={assignments.find((a) => a.slot === slot)}
              bags={bags}
              methods={methods}
              warnings={warnings}
              onLockChange={onLockChange}
            />
          ))}
        </ul>
      </div>
    </li>
  );
}

interface PlannedCupProps {
  day: DayPlan;
  slot: number;
  showCupNumber: boolean;
  assignment: Assignment | undefined;
  bags: ReadonlyMap<Id, Bag>;
  methods: ReadonlyMap<Id, BrewMethod>;
  warnings: readonly PlanWarning[];
  onLockChange: (date: ISODate, slot: number, locked: boolean) => void;
}

function PlannedCup({
  day,
  slot,
  showCupNumber,
  assignment,
  bags,
  methods,
  warnings,
  onLockChange,
}: PlannedCupProps) {
  const cup = showCupNumber ? `Cup ${slot + 1}: ` : '';

  if (!assignment) {
    const noTime = warnings.some(
      (w) => w.type === 'no_time' && w.date === day.date && w.slot === slot,
    );
    const runsOut = warnings.some((w) => w.type === 'runs_out' && w.date === day.date);
    const warned = noTime || runsOut;
    return (
      <li className="flex items-start gap-1.5 text-subhead text-text">
        {warned ? <AlertIcon size={18} className="mt-px shrink-0 text-danger" /> : null}
        <span>
          {warned ? <span className="sr-only">Warning: </span> : null}
          {cup}
          {noTime ? noTimeText(day.brewMinutes) : runsOut ? RUNS_OUT_TEXT : NOT_PLANNED_TEXT}
        </span>
      </li>
    );
  }

  const bagName = bags.get(assignment.bagId)?.name ?? 'A coffee';
  const methodName = methods.get(assignment.methodId)?.name;
  const weekday = weekdayOf(day.date);
  const lockLabel = showCupNumber
    ? `Keep ${bagName} for ${weekday}, cup ${slot + 1}`
    : `Keep ${bagName} for ${weekday}`;

  return (
    <li className="flex items-center gap-3">
      <div className="min-w-0 flex-1">
        <p className="text-body text-text">
          {cup}
          <span className="font-semibold">{bagName}</span>
          {methodName ? <span className="text-text-muted"> · {methodName}</span> : null}
        </p>
        <p className="text-footnote text-text-muted">{assignment.reason}</p>
      </div>
      <IconButton
        label={lockLabel}
        aria-pressed={assignment.locked}
        icon={<LockIcon locked={assignment.locked} />}
        variant={assignment.locked ? 'secondary' : 'quiet'}
        onClick={() => onLockChange(day.date, slot, !assignment.locked)}
      />
    </li>
  );
}
