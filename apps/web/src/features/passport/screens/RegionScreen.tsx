/*
 * One region (/passport/:regionId): its stamp, the coffees of yours that came from it, the
 * estates still to try, and the Coffee Board's facts about it.
 */
import type { ReactNode } from 'react';
import { Link, useParams } from 'react-router';

import { Button } from '@brewday/ui/components/button';
import { Card } from '@brewday/ui/components/card';
import { EmptyState } from '@brewday/ui/components/empty-state';
import { PassportIcon } from '@brewday/ui/components/icons';
import { ListGroup } from '@brewday/ui/components/list-row';
import { Loaded } from '@brewday/ui/components/loaded';
import { PageHeader } from '@brewday/ui/components/page-header';
import { Loading } from '@brewday/ui/components/skeleton';

import {
  COFFEE_REGIONS,
  estatesIn,
  harvestText,
  normalise,
  regionStamps,
  type CoffeeRegion,
} from '../../../core';
import { BagLinkRow } from '../components/BagLinkRow';
import { SampleNotice } from '../components/SampleNotice';
import { Stamp } from '../components/Stamp';
import { plural } from '../components/words';
import { usePassportView, type PassportView } from '../hooks/usePassportView';

export function RegionScreen() {
  const { regionId } = useParams();
  const { view, search } = usePassportView();
  const region = COFFEE_REGIONS.find((r) => r.id === regionId);
  const back = (
    <Button asChild variant="quiet">
      <Link to={{ pathname: '/passport', search }}>Passport</Link>
    </Button>
  );
  if (!region) {
    return (
      <>
        <PageHeader title="Kaapi passport" />
        <EmptyState
          icon={<PassportIcon size={32} />}
          message="There is no such region in the passport."
          action={
            <Button asChild variant="secondary">
              <Link to="/passport">Back to the passport</Link>
            </Button>
          }
        />
      </>
    );
  }
  return (
    <>
      <PageHeader title={region.name} eyebrow={region.place} action={back} />
      <Loaded value={view} fallback={<Loading label="Loading this region" />}>
        {(v) => <Region region={region} view={v} />}
      </Loaded>
    </>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-footnote text-text-muted">{label}</dt>
      <dd className="text-body">{children}</dd>
    </div>
  );
}

function Region({ region, view }: { region: CoffeeRegion; view: PassportView }) {
  const { data, sample, toggle } = view;
  const stamp = regionStamps(data.bags, data.cups).find((s) => s.region === region.id);
  const bags = data.bags.filter((b) => b.region === region.id);
  const cupsOf = (bagId: string) => data.cups.filter((c) => c.bagId === bagId);
  const brewed = (stamp?.estates ?? []).map(normalise);
  const toTry = estatesIn(region.id).filter(
    (e) => !brewed.some((b) => b.includes(normalise(e.name))),
  );

  return (
    <div className="flex flex-col gap-6 pb-6">
      {toggle ? <SampleNotice sample={sample} onToggle={toggle} /> : null}
      {stamp ? (
        <div className="px-8 py-2">
          <Stamp stamp={stamp} sample={sample} className="mx-auto max-w-64" />
        </div>
      ) : (
        <Card>
          <p className="text-body">
            {bags.length > 0
              ? 'Not stamped yet. Brew one of the coffees below and it gets its stamp.'
              : 'Not stamped yet. Brew a coffee from here and it gets its stamp.'}
          </p>
        </Card>
      )}

      {bags.length > 0 ? (
        <ListGroup label={sample ? 'Sample coffees from here' : 'Your coffees from here'}>
          {bags.map((bag) => {
            const cups = cupsOf(bag.id);
            const hard = cups.filter((c) => c.hard).length;
            const details = [
              bag.estate,
              bag.harvestYear !== undefined ? `${harvestText(bag.harvestYear)} crop` : undefined,
              cups.length === 0 ? 'Not brewed yet' : plural(cups.length, 'cup'),
              hard > 0 ? `${hard} on hard days` : undefined,
            ]
              .filter(Boolean)
              .join(' · ');
            return (
              <BagLinkRow
                key={bag.id}
                bagId={bag.id}
                sample={sample}
                title={bag.name}
                subtitle={details}
              />
            );
          })}
        </ListGroup>
      ) : null}

      {toTry.length > 0 ? (
        <section aria-label="Estates to look for">
          <h2 className="mb-1.5 px-1 text-footnote font-semibold tracking-wide text-text-muted uppercase">
            Estates to look for
          </h2>
          <Card>
            <p className="text-body">{toTry.map((e) => e.name).join(', ')}</p>
          </Card>
        </section>
      ) : null}

      <section aria-label="About the region">
        <h2 className="mb-1.5 px-1 text-footnote font-semibold tracking-wide text-text-muted uppercase">
          About the region
        </h2>
        <Card asChild className="flex flex-col gap-3">
          <dl>
            <Fact label="Height">{region.height} m</Fact>
            <Fact label="Grows">{region.grows}</Fact>
            {region.varieties ? <Fact label="Main varieties">{region.varieties}</Fact> : null}
          </dl>
        </Card>
        {region.id !== 'koraput' ? (
          <p className="mt-1.5 px-1 text-footnote text-text-muted">
            From the Coffee Board of India.
          </p>
        ) : null}
      </section>
    </div>
  );
}
