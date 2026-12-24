/*
 * Today (route "/", tab 'today'), wave 2 brief section 2: one card per cup with what to
 * brew and how, one tap to log it, tomorrow's pick in one line, and the planner's warnings.
 */
import { Banner } from '@brewday/ui/components/banner';
import { Button } from '@brewday/ui/components/button';
import { EmptyState } from '@brewday/ui/components/empty-state';
import { Loaded } from '@brewday/ui/components/loaded';
import { PageHeader } from '@brewday/ui/components/page-header';
import { busynessOptions } from '@brewday/ui/components/segmented';
import { Loading } from '@brewday/ui/components/skeleton';
import { spokenTime } from '@brewday/ui/lib/duration';
import { Link } from 'react-router';

import { SlotCard } from '../components/SlotCard';
import { longDate, warningTexts } from '../components/words';
import { useTodayDeps } from '../hooks/deps';
import { useToday, useTodayView, type TodayView } from '../hooks/useTodayView';

export function TodayScreen() {
  const { now } = useTodayDeps();
  const today = useToday(now);
  const view = useTodayView();
  return (
    <>
      <PageHeader title="Today" eyebrow={longDate(today)} />
      <Loaded value={view} fallback={<Loading label="Loading today's coffee" />}>
        {(v) => <TodayBody view={v} />}
      </Loaded>
    </>
  );
}

function TodayBody({ view }: { view: TodayView }) {
  const brewedSlots = view.slots.filter((s) => s.brewEntryId !== undefined);

  if (view.noBags) {
    return (
      <div className="flex flex-col gap-4">
        {brewedSlots.map((s) => (
          <SlotCard
            key={s.slot}
            view={s}
            today={view.today}
            cupsPerDay={view.cupsPerDay}
            brewMinutes={view.day.brewMinutes}
            options={{ ready: [], resting: [], blocked: [] }}
          />
        ))}
        <EmptyState
          message="All your coffees are finished."
          action={
            <Button asChild variant="primary">
              <Link to="/stock">Add a coffee</Link>
            </Button>
          }
        />
      </div>
    );
  }

  const tomorrow = view.tomorrowPicks;
  return (
    <div className="flex flex-col gap-4">
      {view.slots.map((s) => (
        <SlotCard
          key={s.slot}
          view={s}
          today={view.today}
          cupsPerDay={view.cupsPerDay}
          brewMinutes={view.day.brewMinutes}
          options={view.swapOptions(s)}
        />
      ))}

      {brewedSlots.length < view.slots.length ? <DayLine day={view.day} /> : null}

      {tomorrow.length > 0 ? (
        <p className="px-1 text-subhead text-text">
          <span className="font-semibold">Tomorrow: </span>
          {tomorrow.length === 1 && tomorrow[0]
            ? [tomorrow[0].bagName, tomorrow[0].methodName].filter(Boolean).join(', ')
            : tomorrow.map((t) => t.bagName).join(', then ')}
        </p>
      ) : null}

      {warningTexts(view.warnings, view.today, view.tomorrow, view.bagName).map(
        ({ text, link }) => {
          return (
            <Banner
              key={text}
              tone="warning"
              action={
                <Button asChild variant="quiet" className="px-0">
                  {link === 'stock' ? (
                    <Link to="/stock">Open Beans</Link>
                  ) : (
                    <Link to="/plan">Open Schedule</Link>
                  )}
                </Button>
              }
            >
              {text}
            </Banner>
          );
        },
      )}
    </div>
  );
}

/** How today is set, with the way to change it: a heavy day gets a better coffee. */
function DayLine({ day }: { day: TodayView['day'] }) {
  const hint = busynessOptions.find((o) => o.value === `${day.busyness}`)?.hint ?? 'Normal day';
  return (
    <div className="flex items-center justify-between gap-3 px-1">
      <p className="text-subhead text-text">
        <span className="font-semibold">Today: </span>
        {`${hint}${day.important ? ', important' : ''}, ${spokenTime(day.brewMinutes)} to brew`}
      </p>
      <Button asChild variant="secondary">
        <Link to="/plan#today">Change today</Link>
      </Button>
    </div>
  );
}
