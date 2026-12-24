/*
 * Settings (/settings, wave 2 brief section 4.4): how the plan is made, brew methods,
 * exporting and keeping the data, and the app version. Every change saves at once.
 */
import { useEffect, useState, type ReactNode } from 'react';

import { Banner } from '@brewday/ui/components/banner';
import { Button } from '@brewday/ui/components/button';
import { Card } from '@brewday/ui/components/card';
import { ChipGroup } from '@brewday/ui/components/chip-group';
import { Duration } from '@brewday/ui/components/duration';
import { ChevronRightIcon, PlusIcon } from '@brewday/ui/components/icons';
import { ListGroup, ListRow } from '@brewday/ui/components/list-row';
import { Loaded } from '@brewday/ui/components/loaded';
import { NumberField } from '@brewday/ui/components/number-field';
import { PageHeader } from '@brewday/ui/components/page-header';
import { Segmented } from '@brewday/ui/components/segmented';
import { Loading } from '@brewday/ui/components/skeleton';
import { TimeField } from '@brewday/ui/components/time-field';
import { shortTime, spokenTime } from '@brewday/ui/lib/duration';

import { todayLocal, type BrewMethod, type Settings } from '../../../contracts';
import { exportFileName } from '../components/download';
import { MethodSheet } from '../components/MethodSheet';
import { VarietySlider } from '../components/VarietySlider';
import { useSaver } from '../hooks/useSaver';
import { useSettingsDeps } from '../hooks/settingsDeps';

const CUPS_OPTIONS = [
  { value: '1', label: '1', accessibleLabel: '1 cup' },
  { value: '2', label: '2', accessibleLabel: '2 cups' },
  { value: '3', label: '3', accessibleLabel: '3 cups' },
] as const;

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title}>
      <h2 className="mb-2 px-1 text-footnote font-semibold tracking-wide text-text-muted uppercase">
        {title}
      </h2>
      <Card className="flex flex-col gap-5">{children}</Card>
    </section>
  );
}

export function SettingsScreen() {
  const deps = useSettingsDeps();
  const settings = deps.useSettings();
  const methods = deps.useMethods();
  const { run, failed } = useSaver();
  const save = (patch: Parameters<typeof deps.updateSettings>[0]) =>
    void run(() => deps.updateSettings(patch));

  return (
    <>
      <PageHeader title="Settings" />
      <div className="flex flex-col gap-6 pb-6">
        {failed ? (
          <Banner tone="warning" live>
            That change was not saved. Please try again.
          </Banner>
        ) : null}
        <Loaded value={settings} fallback={<Loading label="Loading settings" />}>
          {(s) => <PlanSettings settings={s} methods={methods ?? []} save={save} />}
        </Loaded>
        <Section title="Brew methods">
          <Loaded value={methods} fallback={<Loading label="Loading brew methods" />}>
            {(methods) => <Methods methods={methods} />}
          </Loaded>
        </Section>
        <Section title="Your data">
          <ExportData />
          <KeepData />
        </Section>
        <Section title="About">
          <p className="text-body">Brewday</p>
          <p className="text-subhead text-text-muted">
            {deps.appVersion ? `Version ${deps.appVersion}` : 'This build has no version number.'}
          </p>
        </Section>
      </div>
    </>
  );
}

function byName(methods: readonly BrewMethod[]): BrewMethod[] {
  return [...methods].sort((a, b) => a.name.localeCompare(b.name));
}

function PlanSettings({
  settings,
  methods,
  save,
}: {
  settings: Settings;
  methods: BrewMethod[];
  save: (patch: Partial<Omit<Settings, 'id' | 'createdAt' | 'updatedAt'>>) => void;
}) {
  return (
    <>
      <Section title="Planning">
        <NumberField
          label="Days to plan"
          value={settings.planDays}
          min={3}
          max={14}
          unit="days"
          onValueChange={(planDays) => save({ planDays })}
        />
        <Segmented
          label="Cups a day"
          options={CUPS_OPTIONS}
          value={String(settings.cupsPerDay) as '1' | '2' | '3'}
          onValueChange={(v) => save({ cupsPerDay: Number(v) })}
        />
        <NumberField
          label="Cups before a coffee repeats"
          description="How many cups go by before the same coffee can come back. Heavy days still get your best, and a coffee repeats when nothing else is ready."
          value={settings.noRepeatGap}
          min={0}
          max={14}
          unit="cups"
          onValueChange={(noRepeatGap) => save({ noRepeatGap })}
        />
        <VarietySlider
          value={settings.varietyWeight}
          onValueChange={(varietyWeight) => save({ varietyWeight })}
        />
      </Section>
      <Section title="Brewing">
        {methods.length > 0 ? (
          <div>
            <ChipGroup
              label="Usual method"
              options={byName(methods).map((m) => ({
                value: m.id,
                label: `${m.name}, ${shortTime(m.minutes)}`,
                spokenLabel: `${m.name}, ${spokenTime(m.minutes)}`,
              }))}
              value={settings.defaultMethodId}
              onValueChange={(id) => {
                const minutes = methods.find((m) => m.id === id)?.minutes ?? 0;
                // A usual method that does not fit the usual time would never be picked.
                // Otherwise leave the time out, so a quick second tap cannot write an old one back.
                save({
                  defaultMethodId: id,
                  ...(minutes > settings.defaultBrewMinutes ? { defaultBrewMinutes: minutes } : {}),
                });
              }}
            />
            <p className="mt-1.5 text-footnote text-text-muted">
              Used whenever it fits the day and the coffee. The usual brew time goes up if it needs
              longer.
            </p>
          </div>
        ) : null}
        <TimeField
          label="Usual brew time"
          description="Used for days you have not planned yourself."
          minutes={settings.defaultBrewMinutes}
          min={1}
          max={60}
          onMinutesChange={(defaultBrewMinutes) => save({ defaultBrewMinutes })}
        />
        <NumberField
          label="Usual dose"
          description="Used for coffees you add from now on."
          value={settings.defaultDoseGrams}
          min={1}
          max={100}
          step={0.5}
          unit="g"
          unitLabel="grams"
          onValueChange={(defaultDoseGrams) => save({ defaultDoseGrams })}
        />
      </Section>
    </>
  );
}

function Methods({ methods }: { methods: BrewMethod[] }) {
  const { upsertMethod } = useSettingsDeps();
  const [editing, setEditing] = useState<BrewMethod | null>(null);
  const [open, setOpen] = useState(false);
  const { run } = useSaver();
  const sorted = byName(methods);
  const openFor = (method: BrewMethod | null) => {
    setEditing(method);
    setOpen(true);
  };
  return (
    <>
      {sorted.length > 0 ? (
        <ListGroup aria-label="Brew methods" className="border-0 px-0">
          {sorted.map((m) => (
            <ListRow
              key={m.id}
              title={m.name}
              trailing={
                <span className="flex items-center gap-1">
                  <Duration minutes={m.minutes} />
                  <ChevronRightIcon size={18} />
                </span>
              }
              onPress={() => openFor(m)}
            />
          ))}
        </ListGroup>
      ) : (
        <p className="text-subhead text-text-muted">No brew methods yet.</p>
      )}
      <Button
        variant="secondary"
        className="self-start"
        icon={<PlusIcon size={20} />}
        onClick={() => openFor(null)}
      >
        Add a method
      </Button>
      <MethodSheet
        method={editing}
        open={open}
        onOpenChange={setOpen}
        onSave={(input) => run(() => upsertMethod(input))}
      />
    </>
  );
}

function ExportData() {
  const { exportAll, download, now } = useSettingsDeps();
  const [status, setStatus] = useState<'idle' | 'busy' | 'done' | 'failed'>('idle');
  const [fileName, setFileName] = useState('');

  const onExport = async () => {
    setStatus('busy');
    try {
      const blob = await exportAll();
      const name = exportFileName(todayLocal(now()));
      download(blob, name);
      setFileName(name);
      setStatus('done');
    } catch {
      setStatus('failed');
    }
  };

  return (
    <div>
      <p className="text-subhead text-text-muted">
        Your coffees and plans are kept only on this device. This saves a copy as a file. Brewday
        cannot load that file back in yet, so keep it as a record.
      </p>
      <Button
        variant="secondary"
        className="mt-3"
        disabled={status === 'busy'}
        onClick={() => void onExport()}
      >
        Export my data
      </Button>
      <p role="status" className="mt-2 text-footnote text-text-muted">
        {status === 'done' ? `Saved ${fileName}.` : null}
        {status === 'failed' ? 'The export did not work. Please try again.' : null}
      </p>
    </div>
  );
}

type KeepState = 'checking' | 'kept' | 'not_kept' | 'unknown';

function KeepData() {
  const { checkPersisted, requestPersistentStorage } = useSettingsDeps();
  const [state, setState] = useState<KeepState>('checking');
  const [askedAndRefused, setAskedAndRefused] = useState(false);

  useEffect(() => {
    let live = true;
    void checkPersisted().then((kept) => {
      if (live) setState(kept === undefined ? 'unknown' : kept ? 'kept' : 'not_kept');
    });
    return () => {
      live = false;
    };
  }, [checkPersisted]);

  const ask = async () => {
    const granted = await requestPersistentStorage();
    setState(granted ? 'kept' : state === 'unknown' ? 'unknown' : 'not_kept');
    setAskedAndRefused(!granted);
  };

  const text: Record<KeepState, string> = {
    checking: 'Checking whether this browser keeps your data.',
    kept: 'This browser has agreed to keep your data.',
    not_kept: 'This browser may clear your data if the device runs low on space.',
    unknown: 'This browser does not say whether it will keep your data.',
  };

  return (
    <div>
      <h3 className="text-body font-semibold">Keep my data on this device</h3>
      <p role="status" className="mt-1 text-subhead text-text-muted">
        {text[state]}
        {askedAndRefused ? ' It did not agree this time. You can ask again later.' : null}
      </p>
      {state === 'kept' ? null : (
        <Button
          variant="secondary"
          className="mt-3"
          disabled={state === 'checking'}
          onClick={() => void ask()}
        >
          Ask to keep my data
        </Button>
      )}
    </div>
  );
}
