/*
 * The Kaapi passport (/passport): the map, a stamp for each region brewed, what was brewed
 * on the hardest days, bags whose region is not known yet, and the regions still to brew.
 */
import { useRef, useState } from 'react';
import { Link } from 'react-router';

import { Banner } from '@brewday/ui/components/banner';
import { Button } from '@brewday/ui/components/button';
import { Card } from '@brewday/ui/components/card';
import { ChevronRightIcon } from '@brewday/ui/components/icons';
import { ListGroup, ListRow } from '@brewday/ui/components/list-row';
import { Loaded } from '@brewday/ui/components/loaded';
import { PageHeader } from '@brewday/ui/components/page-header';
import { Segmented } from '@brewday/ui/components/segmented';
import { Loading } from '@brewday/ui/components/skeleton';

import {
  COFFEE_REGIONS,
  hardestCups,
  regionById,
  regionStamps,
  unplacedBags,
  type PlaceGuess,
} from '../../../core';
import type { Bag } from '../../../contracts';
import { BagLinkRow } from '../components/BagLinkRow';
import { RegionMap } from '../components/RegionMap';
import { SampleNotice } from '../components/SampleNotice';
import { Stamp } from '../components/Stamp';
import { formatDay, hardnessText } from '../components/words';
import { usePassportDeps } from '../hooks/deps';
import type { PassportData } from '../hooks/usePassport';
import { usePassportView, type PassportView } from '../hooks/usePassportView';
import { useSaver } from '../hooks/useSaver';

const VIEWS = [
  { value: 'all', label: 'Every day' },
  { value: 'hard', label: 'Hard days' },
] as const;
type DaysShown = (typeof VIEWS)[number]['value'];

/** The hardest-days list stops here; the stamps above it still count every cup. */
const HARDEST_SHOWN = 10;

export function PassportScreen() {
  const { view, search } = usePassportView();
  return (
    <>
      <PageHeader
        title="Kaapi passport"
        eyebrow={view?.sample ? 'Sample coffees' : "Indian coffee you've brewed"}
        action={
          <Button asChild variant="quiet">
            <Link to="/stock">All beans</Link>
          </Button>
        }
      />
      <Loaded value={view} fallback={<Loading label="Opening your passport" />}>
        {(v) => <Passport view={v} search={search} />}
      </Loaded>
    </>
  );
}

function Passport({ view, search }: { view: PassportView; search: string }) {
  const { data, sample, toggle } = view;
  const [days, setDays] = useState<DaysShown>('all');
  const { bags, cups } = data;
  const hardOnly = days === 'hard';
  const shown = hardOnly ? cups.filter((c) => c.hard) : cups;
  const stamps = regionStamps(bags, shown);
  const stamped = new Set(stamps.map((s) => s.region));
  const left = COFFEE_REGIONS.filter((r) => !stamped.has(r.id));
  const waiting = (regionId: string) =>
    bags.find((b) => b.region === regionId && b.status !== 'finished');

  return (
    <div className="flex flex-col gap-6 pb-6">
      {toggle ? <SampleNotice sample={sample} onToggle={toggle} /> : null}
      <div className="flex flex-col gap-3">
        <Segmented
          label="Which days to show"
          hideLabel
          options={VIEWS}
          value={days}
          onValueChange={setDays}
        />
        <p role="status" className="px-1 text-body">
          {stamps.length} of {COFFEE_REGIONS.length} regions brewed
          {hardOnly ? ' on hard days' : ''}
          {sample ? ' in the samples' : ''}.
        </p>
        <RegionMap stamped={stamped} search={search} />
      </div>

      {stamps.length > 0 ? (
        <section aria-label={sample ? 'Sample stamps' : 'Your stamps'}>
          <h2 className="mb-3 px-1 text-footnote font-semibold tracking-wide text-text-muted uppercase">
            {sample ? 'Sample stamps' : 'Your stamps'}
          </h2>
          {/* Safari drops the list role when list-style is none; keep it explicit. */}
          {/* eslint-disable-next-line jsx-a11y/no-redundant-roles */}
          <ul role="list" className="grid grid-cols-[repeat(auto-fill,minmax(160px,1fr))] gap-3">
            {stamps.map((s) => (
              <li key={s.region}>
                <Link
                  to={{ pathname: `/passport/${s.region}`, search }}
                  className="block h-full rounded-md p-1"
                >
                  <Stamp
                    stamp={s}
                    sample={sample}
                    className="h-full"
                    {...(hardOnly ? { cupsNote: 'on hard days' } : {})}
                  />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : (
        <Card>
          <p className="text-body">
            {hardOnly
              ? 'No stamps from hard days yet. A hard day is one you set to 4 or 5, or an important day set to 3.'
              : 'No stamps yet. Brew a cup from a region and it gets stamped here.'}
          </p>
        </Card>
      )}

      {hardOnly ? <HardestDays data={data} sample={sample} /> : null}
      {/* Its buttons save to real bags, so it never shows for samples. */}
      {!hardOnly && !sample ? <Unplaced bags={bags} /> : null}

      {left.length > 0 ? (
        <ListGroup label={hardOnly ? 'Not brewed on a hard day' : 'Still to brew'}>
          {left.map((r) => {
            const bag = hardOnly ? undefined : waiting(r.id);
            return (
              <ListRow
                key={r.id}
                asChild
                title={r.name}
                subtitle={
                  <span className="block whitespace-normal">
                    {bag
                      ? sample
                        ? `${bag.name} (sample) is added but not brewed.`
                        : `${bag.name} is on your shelf. Brew it for the stamp.`
                      : r.place}
                  </span>
                }
                trailing={<ChevronRightIcon size={18} />}
              >
                <Link to={{ pathname: `/passport/${r.id}`, search }} />
              </ListRow>
            );
          })}
        </ListGroup>
      ) : null}

      <p className="px-1 text-footnote text-text-muted">
        Regions follow the Coffee Board of India, plus Koraput. The map is a sketch of the coast and
        shows no borders.
      </p>
    </div>
  );
}

function HardestDays({ data, sample }: { data: PassportData; sample: boolean }) {
  const names = new Map(data.bags.map((b) => [b.id, b]));
  const hardest = hardestCups(data.cups);
  if (hardest.length === 0) return null;
  return (
    <ListGroup label={sample ? 'Hardest sample days' : 'Your hardest days'}>
      {hardest.slice(0, HARDEST_SHOWN).map((cup) => {
        const bag = names.get(cup.bagId);
        return (
          <BagLinkRow
            key={cup.id}
            bagId={cup.bagId}
            sample={sample}
            title={bag?.name ?? 'A coffee'}
            subtitle={`${formatDay(cup.date)} · ${hardnessText(cup)}`}
          />
        );
      })}
    </ListGroup>
  );
}

/** Bags with no region yet. One tap accepts the app's reading of the bag's name. */
function Unplaced({ bags }: { bags: readonly Bag[] }) {
  const { updateBag } = usePassportDeps();
  const { run, failed } = useSaver();
  const heading = useRef<HTMLHeadingElement>(null);
  const [said, setSaid] = useState('');
  const unplaced = unplacedBags(bags);
  if (unplaced.length === 0 && !said && !failed) return null;

  const accept = async (bag: Bag, guess: PlaceGuess) => {
    const ok = await run(() =>
      updateBag(bag.id, {
        region: guess.region,
        ...(guess.estate && !bag.estate ? { estate: guess.estate } : {}),
      }),
    );
    if (!ok) return;
    setSaid(`${bag.name} is now under ${regionById(guess.region).name}.`);
    // The row goes away; keep focus in this section.
    heading.current?.focus();
  };

  return (
    <section aria-label="Where are these from?">
      <h2
        ref={heading}
        tabIndex={-1}
        className="mb-1.5 px-1 text-footnote font-semibold tracking-wide text-text-muted uppercase outline-none"
      >
        Where are these from?
      </h2>
      {failed ? (
        <Banner tone="warning" live>
          That change was not saved. Please try again.
        </Banner>
      ) : null}
      <p role="status" className="px-1 text-subhead text-text-muted">
        {said}
      </p>
      {unplaced.length > 0 ? (
        <ListGroup aria-label="Coffees with no region" className="mt-1.5">
          {unplaced.map(({ bag, guess }) => (
            <li key={bag.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
              <span className="min-w-0 flex-1 basis-40">
                <span className="block text-body">{bag.name}</span>
                <span className="block text-footnote text-text-muted">
                  {guess
                    ? `Looks like ${regionById(guess.region).name}. Is that right?`
                    : 'No region yet.'}
                </span>
              </span>
              <span className="flex shrink-0 gap-2">
                {guess ? (
                  <Button
                    variant="secondary"
                    aria-label={`Yes, ${bag.name} is from ${regionById(guess.region).name}`}
                    onClick={() => void accept(bag, guess)}
                  >
                    Yes
                  </Button>
                ) : null}
                <Button asChild variant="quiet">
                  <Link
                    to={`/stock/${bag.id}`}
                    aria-label={`${guess ? 'Change' : 'Add'} where ${bag.name} is from`}
                  >
                    {guess ? 'Change' : 'Add'}
                  </Link>
                </Button>
              </span>
            </li>
          ))}
        </ListGroup>
      ) : null}
    </section>
  );
}
