/*
 * /dev/kit: every UI kit component in every state, with fixture data. Development builds
 * only (see routes.tsx). Wave 2 agents use it as their reference, and the Playwright test
 * in apps/web/e2e/dev-kit.spec.ts runs axe on it in all four theme combinations.
 * The page breaks the "one primary button per screen" rule on purpose, to show the variant.
 */
import { Banner } from '@brewday/ui/components/banner';
import { BrewCard } from '@brewday/ui/components/brew-card';
import { Button } from '@brewday/ui/components/button';
import { Card } from '@brewday/ui/components/card';
import { ChipGroup } from '@brewday/ui/components/chip-group';
import { DateField } from '@brewday/ui/components/date-field';
import { ConfirmDialog } from '@brewday/ui/components/dialog';
import { EmptyState } from '@brewday/ui/components/empty-state';
import { FreshnessBar } from '@brewday/ui/components/freshness-bar';
import { IconButton } from '@brewday/ui/components/icon-button';
import { BeanIcon, ChevronRightIcon, CloseIcon, PlusIcon } from '@brewday/ui/components/icons';
import { ListGroup, ListRow } from '@brewday/ui/components/list-row';
import { Loaded } from '@brewday/ui/components/loaded';
import { NumberField } from '@brewday/ui/components/number-field';
import { PageHeader } from '@brewday/ui/components/page-header';
import { busynessOptions, Segmented } from '@brewday/ui/components/segmented';
import { Sheet } from '@brewday/ui/components/sheet';
import { Loading, Skeleton } from '@brewday/ui/components/skeleton';
import { SortableList } from '@brewday/ui/components/sortable-list';
import { TabBar } from '@brewday/ui/components/tab-bar';
import { Tile } from '@brewday/ui/components/tile';
import { useToast } from '@brewday/ui/components/toast';
import { Toggle } from '@brewday/ui/components/toggle';
import { useEffect, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router';

import type { AgeChip, Bag } from '../../contracts';
import { aeroPress, bags6, dayPlans6, FIXTURE_TODAY, onlyBag, pourOver } from '../../fixtures';
import { RouterTabLink, TABS } from '../tabs';
import { brewCardProps, dayRowProps, freshnessProps, sortableItems, weekday } from './fixtureProps';

type Theme = 'green-bean' | 'guava-plum' | 'mono';
type Mode = 'light' | 'dark';

/** Applies a theme and mode to <html> while the kit is open, and restores them after. */
function useThemePreview(theme: Theme, mode: Mode | 'system') {
  useEffect(() => {
    const root = document.documentElement;
    const before = { theme: root.dataset.theme, dark: root.classList.contains('dark') };
    root.dataset.theme = theme;
    if (mode !== 'system') root.classList.toggle('dark', mode === 'dark');
    return () => {
      if (before.theme) root.dataset.theme = before.theme;
      root.classList.toggle('dark', before.dark);
    };
  }, [theme, mode]);
}

function readInitial(params: URLSearchParams): { theme: Theme; mode: Mode | 'system' } {
  const asked = params.get('theme');
  const theme: Theme = asked === 'guava-plum' || asked === 'mono' ? asked : 'green-bean';
  const mode = params.get('mode');
  return { theme, mode: mode === 'light' || mode === 'dark' ? mode : 'system' };
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  const id = `kit-${title.toLowerCase().replace(/[^a-z]+/g, '-')}`;
  return (
    <section aria-labelledby={id} className="mt-8">
      <h2 id={id} className="mb-3 text-title-s font-semibold text-text">
        {title}
      </h2>
      <div className="flex flex-col gap-4">{children}</div>
    </section>
  );
}

const ageOptions: { value: AgeChip; label: string }[] = [
  { value: 'this_week', label: 'This week' },
  { value: 'two_weeks', label: 'Two weeks' },
  { value: 'three_to_four_weeks', label: '3 to 4 weeks' },
  { value: 'older', label: 'Older' },
  { value: 'unknown', label: "Don't know" },
];

const bagById = new Map<string, Bag>(bags6.map((b) => [b.id, b]));

export function DevKit() {
  const [params] = useSearchParams();
  const initial = readInitial(params);
  const [theme, setTheme] = useState<Theme>(initial.theme);
  const [mode, setMode] = useState<Mode | 'system'>(initial.mode);
  useThemePreview(theme, mode);

  const toast = useToast();
  const [age, setAge] = useState<AgeChip | undefined>('two_weeks');
  const [busy, setBusy] = useState<'1' | '2' | '3' | '4' | '5'>('5');
  const [important, setImportant] = useState(true);
  const [frozen, setFrozen] = useState(false);
  const [dose, setDose] = useState(15);
  const [roastDate, setRoastDate] = useState<string | undefined>('2026-12-10');
  const [ranked, setRanked] = useState(() => sortableItems(bags6));
  const [loaded, setLoaded] = useState(false);

  const pick = bags6[0] as Bag;
  const resting = bags6[1] as Bag;
  const fading = bags6[5] as Bag;
  const frozenBag = bags6[3] as Bag;

  return (
    <main className="mx-auto max-w-lg px-4 pb-32 text-text">
      <PageHeader eyebrow="Development only" title="UI kit" />
      <p className="text-subhead text-text-muted">
        Every @brewday/ui component with fixture data (today is {weekday(FIXTURE_TODAY).long},{' '}
        {FIXTURE_TODAY}).
      </p>

      <Section title="Theme">
        <Segmented
          label="Theme"
          options={[
            { value: 'green-bean', label: 'Green bean' },
            { value: 'guava-plum', label: 'Guava-plum' },
            { value: 'mono', label: 'Monotone' },
          ]}
          value={theme}
          onValueChange={setTheme}
        />
        <Segmented
          label="Mode"
          options={[
            { value: 'system', label: 'System' },
            { value: 'light', label: 'Light' },
            { value: 'dark', label: 'Dark' },
          ]}
          value={mode}
          onValueChange={setMode}
        />
      </Section>

      <Section title="Brew card">
        <BrewCard
          {...brewCardProps(pick, pourOver, '8:00 AM')}
          actions={
            <>
              <Button variant="onCard">Start brew</Button>
              <Button variant="onCard">Swap</Button>
            </>
          }
        >
          <FreshnessBar {...freshnessProps(pick, FIXTURE_TODAY)} hideText />
        </BrewCard>
        <BrewCard {...brewCardProps(onlyBag, aeroPress, '7:30 AM')} headingLevel={3} />
      </Section>

      <Section title="Buttons">
        <Button variant="primary" fullWidth>
          Plan the week
        </Button>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary">Swap</Button>
          <Button variant="quiet">Not now</Button>
          <Button variant="danger">Finish bag</Button>
          <Button variant="secondary" disabled>
            Disabled
          </Button>
          <Button asChild variant="secondary">
            <Link to="/dev/kit">A link</Link>
          </Button>
        </div>
        <div className="flex flex-wrap gap-2">
          <IconButton label="New bag" icon={<PlusIcon />} />
          <IconButton label="Close" icon={<CloseIcon />} variant="quiet" />
          <IconButton label="New bag, primary" icon={<PlusIcon />} variant="primary" />
          <IconButton label="Remove" icon={<CloseIcon />} variant="danger" />
        </div>
      </Section>

      <Section title="Card and list">
        <Card>
          <p className="text-headline">{fading.name}</p>
          <p className="text-footnote text-text-muted">{fading.roaster}</p>
          <FreshnessBar {...freshnessProps(fading, FIXTURE_TODAY)} className="mt-3" />
        </Card>
        <ListGroup label="This week">
          {dayPlans6.slice(0, 4).map((day, i) => {
            const row = dayRowProps(day, bagById.get(bags6[i]?.id ?? ''));
            return (
              <ListRow
                key={day.id}
                leading={
                  <Tile tone={day.important ? 'accent' : 'chip'} accessibleLabel={row.tileLabel}>
                    {row.tile}
                  </Tile>
                }
                title={row.title}
                subtitle={row.subtitle}
                onPress={() => toast.show({ message: `Opened ${row.tileLabel}.` })}
                trailing={<ChevronRightIcon size={18} />}
              />
            );
          })}
          <ListRow
            leading={<Tile>SUN</Tile>}
            title="Nothing planned"
            subtitle="A slow morning, then."
          />
        </ListGroup>
        <ListGroup label="Rows as links">
          <ListRow
            asChild
            title={pick.name}
            subtitle="Opens the bag"
            trailing={<ChevronRightIcon size={18} />}
          >
            <Link to="/dev/kit" />
          </ListRow>
        </ListGroup>
      </Section>

      <Section title="Choices and fields">
        <ChipGroup
          label="How old is the bag?"
          options={ageOptions}
          value={age}
          onValueChange={setAge}
        />
        <Segmented
          label="How busy is Thursday?"
          options={busynessOptions}
          value={busy}
          onValueChange={setBusy}
        />
        <div className="rounded-md border border-border bg-surface px-3">
          <Toggle
            label="Important day"
            description="Gets your favourite coffee that's at its best."
            checked={important}
            onCheckedChange={setImportant}
          />
          <Toggle label="Frozen" checked={frozen} onCheckedChange={setFrozen} />
          <Toggle label="Disabled switch" checked={false} onCheckedChange={() => {}} disabled />
        </div>
        <NumberField
          label="Dose"
          value={dose}
          onValueChange={setDose}
          min={5}
          max={40}
          step={0.5}
          unit="g"
          unitLabel="grams"
          description="Ground coffee per cup."
        />
        <DateField
          label="Roast date"
          value={roastDate}
          onValueChange={setRoastDate}
          max={FIXTURE_TODAY}
          outOfRangeMessage="The roast date can't be after today."
          description="Printed on the bag."
        />
      </Section>

      <Section title="Sortable list">
        <SortableList
          label="Your bags, favourite first"
          items={ranked}
          onReorder={(ids) =>
            setRanked(
              ids.map((id) => ranked.find((item) => item.id === id) as (typeof ranked)[number]),
            )
          }
        />
      </Section>

      <Section title="Freshness">
        {[resting, pick, fading, frozenBag].map((bag) => (
          <div key={bag.id}>
            <p className="text-subhead font-semibold">{bag.name}</p>
            <FreshnessBar {...freshnessProps(bag, FIXTURE_TODAY)} />
          </div>
        ))}
        <div>
          <p className="text-subhead font-semibold">No roast date</p>
          <FreshnessBar restDays={5} peakEndDay={28} fadeEndDay={49} ageDays={null} />
        </div>
      </Section>

      <Section title="Banners">
        <Banner>Your plan runs to Sunday. It updates when you add or finish a bag.</Banner>
        <Banner
          tone="warning"
          title="Two cups may go stale."
          action={<Button variant="secondary">See the plan</Button>}
        >
          {fading.name} fades before you can finish it.
        </Banner>
      </Section>

      <Section title="Empty state">
        <Card>
          <EmptyState
            icon={<BeanIcon size={32} />}
            message="No bags yet. Add the first one you have open."
            action={<Button variant="secondary">Add a bag</Button>}
          />
        </Card>
      </Section>

      <Section title="Loading">
        <Toggle label="Data loaded" checked={loaded} onCheckedChange={setLoaded} />
        <Loaded value={loaded ? bags6 : undefined} fallback={<Loading label="Loading your bags" />}>
          {(bags) => <p className="text-body">{bags.length} bags loaded.</p>}
        </Loaded>
        <Skeleton className="h-10 w-1/2" />
      </Section>

      <Section title="Sheet, dialog and toast">
        <div className="flex flex-wrap gap-2">
          <Sheet
            title="Swap today's coffee"
            description="Pick another bag for this cup."
            trigger={<Button>Open sheet</Button>}
            footer={<Button variant="primary">Use this bag</Button>}
          >
            <ChipGroup
              label="Why swap?"
              options={[
                { value: 'prefer', label: 'Fancy another' },
                { value: 'no_time', label: 'No time' },
                { value: 'ran_out', label: 'Ran out' },
              ]}
              value={undefined}
              onValueChange={() => {}}
            />
          </Sheet>
          <ConfirmDialog
            title={`Finish ${pick.name}?`}
            description="It leaves your rotation. Its brews stay in your log."
            confirmLabel="Finish bag"
            destructive
            onConfirm={() => toast.show({ message: 'Bag finished.' })}
            trigger={<Button variant="danger">Finish bag</Button>}
          />
          <ConfirmDialog
            title="Replan the week?"
            description="Unlocked cups may move to other days."
            confirmLabel="Replan"
            onConfirm={() => toast.show({ message: 'Replanned.' })}
            trigger={<Button>Confirm dialog</Button>}
          />
          <Button
            onClick={() =>
              toast.show({
                message: 'Brewed.',
                actionLabel: 'Undo',
                actionAltText: 'Undo the brew',
                onAction: () => toast.show({ message: 'Brew undone.' }),
              })
            }
          >
            Show toast
          </Button>
        </div>
      </Section>

      <Section title="Tab bar">
        <TabBar
          label="Tab bar preview"
          className="static rounded-md border"
          linkComponent={RouterTabLink}
          items={TABS.map((tab) => ({ ...tab, active: tab.key === 'today' }))}
        />
      </Section>
    </main>
  );
}
