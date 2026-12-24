/*
 * One bag (/stock/:bagId, wave 2 brief section 4.3). Every field saves as soon as it is
 * changed (updateBag), storage with setStorage so frozen days are counted, grams with
 * correctGrams, and Finish bag with finishBag behind a confirmation. History below, then
 * Delete for a coffee added by mistake (deleteBag, behind a confirmation).
 */
import { useRef, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router';

import { Banner } from '@brewday/ui/components/banner';
import { Button } from '@brewday/ui/components/button';
import { Card } from '@brewday/ui/components/card';
import { ChipGroup } from '@brewday/ui/components/chip-group';
import { DateField } from '@brewday/ui/components/date-field';
import { ConfirmDialog } from '@brewday/ui/components/dialog';
import { EmptyState } from '@brewday/ui/components/empty-state';
import { FreshnessBar } from '@brewday/ui/components/freshness-bar';
import { BeanIcon } from '@brewday/ui/components/icons';
import { Loaded } from '@brewday/ui/components/loaded';
import { NumberField } from '@brewday/ui/components/number-field';
import { PageHeader } from '@brewday/ui/components/page-header';
import { SelectField } from '@brewday/ui/components/select-field';
import { Loading } from '@brewday/ui/components/skeleton';
import { useToast } from '@brewday/ui/components/toast';

import {
  todayLocal,
  type Bag,
  type BagRegion,
  type BagState,
  type BrewMethod,
  type LogEntry,
  type PlanWarning,
} from '../../../contracts';
import { BagHistory } from '../components/BagHistory';
import { CorrectGramsSheet } from '../components/CorrectGramsSheet';
import { EditableText } from '../components/EditableText';
import { FreshnessEditor } from '../components/FreshnessEditor';
import {
  HARVEST_UNKNOWN,
  harvestOptions,
  NO_REGION,
  REGION_OPTIONS,
} from '../components/growWords';
import { checkedMethods, MethodChecklist, toMethodIds } from '../components/MethodChecklist';
import {
  AGE_OPTIONS,
  deleteText,
  dosesLeftText,
  formatAt,
  plural,
  ROAST_LEVEL_OPTIONS,
  staleText,
  STORAGE_OPTIONS,
} from '../components/words';
import { useSaver } from '../hooks/useSaver';
import { useStockDeps } from '../hooks/stockDeps';

interface DetailData {
  bags: Bag[];
  states: BagState[];
  warnings: PlanWarning[];
  methods: BrewMethod[];
  log: LogEntry[];
}

export function BagDetailScreen() {
  const { bagId = '' } = useParams();
  const { useBags, useBagStates, useWarnings, useMethods, useLog } = useStockDeps();
  // useBag cannot tell "still loading" from "no such bag" (both are undefined), so the
  // screen reads the whole list and looks the bag up.
  const bags = useBags();
  const states = useBagStates();
  const warnings = useWarnings();
  const methods = useMethods();
  const log = useLog({ bagId });
  const loaded: DetailData | undefined =
    bags && states && warnings && methods && log
      ? { bags, states, warnings, methods, log }
      : undefined;

  return (
    <Loaded
      value={loaded}
      fallback={
        <>
          <PageHeader title="Beans" />
          <Loading label="Loading this coffee" />
        </>
      }
    >
      {(d) => {
        const bag = d.bags.find((b) => b.id === bagId);
        if (!bag) {
          return (
            <>
              <PageHeader title="Beans" />
              <EmptyState
                icon={<BeanIcon size={32} />}
                message="This coffee is not here any more."
                action={
                  <Button asChild variant="secondary">
                    <Link to="/stock">Back to Beans</Link>
                  </Button>
                }
              />
            </>
          );
        }
        return <BagDetail bag={bag} data={d} />;
      }}
    </Loaded>
  );
}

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

function BagDetail({ bag, data }: { bag: Bag; data: DetailData }) {
  const deps = useStockDeps();
  const { run, failed } = useSaver();
  const navigate = useNavigate();
  const toast = useToast();
  const summary = useRef<HTMLDivElement>(null);
  const state = data.states.find((s) => s.bag.id === bag.id);
  const stale = data.warnings.find((w) => w.type === 'will_go_stale' && w.bagId === bag.id);
  const finished = bag.status === 'finished';
  const finishedAt = data.log.filter((e) => e.type === 'finished' && e.bagId === bag.id).at(-1)?.at;
  const undone = new Set(data.log.flatMap((e) => (e.type === 'unbrewed' ? [e.brewedEntryId] : [])));
  const brews = data.log.filter((e) => e.type === 'brewed' && !undone.has(e.id)).length;
  const names = new Map(data.bags.map((b) => [b.id, b.name]));
  const today = todayLocal(deps.now());
  const update = (patch: Parameters<typeof deps.updateBag>[1]) =>
    void run(() => deps.updateBag(bag.id, patch));

  return (
    <>
      <PageHeader
        title={bag.name}
        eyebrow={bag.roaster ?? 'Beans'}
        action={
          <Button asChild variant="quiet">
            <Link to="/stock">All beans</Link>
          </Button>
        }
      />
      <div className="flex flex-col gap-6 pb-6">
        {failed ? (
          <Banner tone="warning" live>
            That change was not saved. Please try again.
          </Banner>
        ) : null}

        <Card ref={summary} tabIndex={-1} className="flex flex-col gap-3 outline-none">
          {finished ? (
            <p className="text-body">
              {finishedAt ? `Finished on ${formatAt(finishedAt)}.` : 'Finished.'}
            </p>
          ) : (
            <>
              <FreshnessBar
                restDays={bag.freshness.restDays}
                peakEndDay={bag.freshness.peakEndDay}
                fadeEndDay={bag.freshness.fadeEndDay}
                ageDays={state?.ageDays ?? null}
                frozen={bag.storage === 'frozen'}
              />
              {state ? (
                <p className="text-body">
                  {state.gramsLeft} g left of {bag.gramsTotal} g · {dosesLeftText(state.dosesLeft)}
                </p>
              ) : null}
            </>
          )}
          {bag.frozenDays > 0 ? (
            <p className="text-subhead text-text-muted">
              {plural(bag.frozenDays, 'day')} in the freezer so far. Those days do not count towards
              its age.
            </p>
          ) : null}
          {stale && stale.type === 'will_go_stale' && stale.dosesWasted > 0 ? (
            <Banner tone="warning">{staleText(stale.dosesWasted)}</Banner>
          ) : null}
          {!finished && state ? (
            <div className="flex flex-wrap gap-2">
              <CorrectGramsSheet
                bagName={bag.name}
                gramsLeft={state.gramsLeft}
                gramsTotal={bag.gramsTotal}
                onSave={(grams) => run(() => deps.correctGrams(bag.id, grams))}
              />
              <ConfirmDialog
                title={`Finish ${bag.name}?`}
                description="It leaves the plan and moves to Finished. Its history stays."
                confirmLabel="Finish bag"
                destructive
                onConfirm={() =>
                  void run(() => deps.finishBag(bag.id)).then((ok) => {
                    // The buttons go away once the bag is finished; keep focus on the summary.
                    if (ok) summary.current?.focus();
                  })
                }
                trigger={<Button variant="danger">Finish bag</Button>}
              />
            </div>
          ) : null}
        </Card>

        {!finished ? (
          <Section title="Storage">
            <ChipGroup
              label="Where is it kept?"
              options={STORAGE_OPTIONS}
              value={bag.storage}
              onValueChange={(to) => void run(() => deps.setStorage(bag.id, to))}
            />
          </Section>
        ) : null}

        <Section title="Details">
          <EditableText
            label="Name"
            value={bag.name}
            requiredMessage="Give the coffee a name."
            autoComplete="off"
            onCommit={(name) => update({ name })}
          />
          <EditableText
            label="Roaster"
            value={bag.roaster ?? ''}
            autoComplete="off"
            onCommit={(roaster) => update({ roaster: roaster || undefined })}
          />
          <SelectField
            label="Where it was grown"
            options={REGION_OPTIONS}
            value={bag.region ?? NO_REGION}
            onValueChange={(region) => update({ region: (region as BagRegion) || undefined })}
          />
          {bag.region !== undefined && bag.region !== 'elsewhere' ? (
            <>
              <EditableText
                label="Estate"
                value={bag.estate ?? ''}
                autoComplete="off"
                onCommit={(estate) => update({ estate: estate || undefined })}
              />
              <ChipGroup
                label="Crop"
                options={harvestOptions(today, bag.harvestYear)}
                value={bag.harvestYear === undefined ? HARVEST_UNKNOWN : String(bag.harvestYear)}
                onValueChange={(v) =>
                  update({ harvestYear: v === HARVEST_UNKNOWN ? undefined : Number(v) })
                }
              />
            </>
          ) : null}
          <EditableText
            label="Origin"
            value={bag.origin ?? ''}
            autoComplete="off"
            onCommit={(origin) => update({ origin: origin || undefined })}
          />
          <EditableText
            label="Process"
            value={bag.process ?? ''}
            autoComplete="off"
            onCommit={(process) => update({ process: process || undefined })}
          />
          <ChipGroup
            label="Roast level"
            options={ROAST_LEVEL_OPTIONS}
            value={bag.roastLevel}
            onValueChange={(roastLevel) => update({ roastLevel })}
          />
          <DateField
            label="Roast date"
            value={bag.roastDate}
            max={today}
            outOfRangeMessage="The roast date cannot be after today."
            onValueChange={(roastDate) => update({ roastDate })}
          />
          {bag.roastDate ? null : (
            <ChipGroup
              label="How long ago was it roasted?"
              options={AGE_OPTIONS}
              value={bag.ageChip}
              onValueChange={(ageChip) => update({ ageChip })}
            />
          )}
          <EditableText
            label="Link to the coffee's page"
            type="url"
            inputMode="url"
            autoComplete="off"
            value={bag.sourceUrl ?? ''}
            validate={(v) =>
              /^https?:\/\/\S+$/i.test(v) ? undefined : 'Start the link with https://'
            }
            onCommit={(sourceUrl) => update({ sourceUrl: sourceUrl || undefined })}
          />
          <NumberField
            label="Grams in the bag"
            value={bag.gramsTotal}
            min={1}
            max={5000}
            step={10}
            unit="g"
            unitLabel="grams"
            onValueChange={(gramsTotal) => update({ gramsTotal })}
          />
          <NumberField
            label="Dose"
            value={bag.doseGrams}
            min={1}
            max={100}
            step={0.5}
            unit="g"
            unitLabel="grams"
            onValueChange={(doseGrams) => update({ doseGrams })}
          />
          <MethodChecklist
            methods={data.methods}
            checked={checkedMethods(bag.methodIds, data.methods)}
            onToggle={(id, on) => {
              const next = checkedMethods(bag.methodIds, data.methods);
              if (on) next.add(id);
              else next.delete(id);
              // A bag needs at least one method; unticking the last one does nothing.
              if (next.size === 0) return;
              update({ methodIds: toMethodIds(next, data.methods) });
            }}
          />
        </Section>

        <Section title="Freshness">
          <FreshnessEditor
            curve={bag.freshness}
            defaultCurve={deps.defaultCurve(bag.roastLevel)}
            onChange={(freshness) => update({ freshness })}
          />
        </Section>

        <BagHistory
          bagId={bag.id}
          entries={data.log}
          nameOf={(id) => names.get(id) ?? 'another coffee'}
        />

        <div className="flex flex-col items-start gap-2 px-1">
          <p className="text-subhead text-text-muted">
            Added by mistake? Deleting removes this coffee and its history.
          </p>
          <ConfirmDialog
            title={`Delete ${bag.name}?`}
            description={deleteText(brews)}
            confirmLabel="Delete coffee"
            destructive
            onConfirm={() =>
              void run(() => deps.deleteBag(bag.id)).then((ok) => {
                if (!ok) return;
                toast.show({ message: `${bag.name} deleted.` });
                void navigate('/stock', { replace: true });
              })
            }
            trigger={<Button variant="secondary">Delete coffee</Button>}
          />
        </div>
      </div>
    </>
  );
}
