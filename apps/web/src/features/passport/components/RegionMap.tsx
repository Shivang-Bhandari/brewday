/*
 * The passport's map: the southern coast with 11 regions, and two small panels for the
 * Eastern Ghats and the northeast. It is a sketch of the coast only and draws no country
 * or state border (docs/kaapi-passport.md says why).
 *
 * The whole map is hidden from screen readers and skipped by the Tab key: the stamps and
 * the "Still to brew" list under it hold every region, with the same links. Tapping a name
 * here is a shortcut. A brewed region has a filled dot with a tick, and bold ink, so the
 * difference never rests on colour.
 */
import { Link } from 'react-router';

import { cn } from '@brewday/ui/lib/utils';

import type { CoffeeRegionId } from '../../../contracts';
import { regionById } from '../../../core';
import { EAST_COAST, SOUTH_COAST } from './coast';

/** Map units per degree. North-south is stretched a little, as on a Mercator map. */
const SCALE = 44;
const STRETCH = 1.02;

type Project = (lon: number, lat: number) => [number, number];
const projectFrom =
  (west: number, north: number): Project =>
  (lon, lat) => [(lon - west) * SCALE, (north - lat) * SCALE * STRETCH];

const south = projectFrom(72.4, 14.1);
const east = projectFrom(80.5, 19.6);

interface Pin {
  id: CoffeeRegionId;
  /** A place in the region (longitude, latitude), from the sources in the docs. */
  at: [number, number];
  /** Where the name goes, in map units: its middle height and the edge nearest the dot. */
  label: [number, number];
  side: 'left' | 'right';
}

const SOUTH_PINS: readonly Pin[] = [
  { id: 'bababudangiris', at: [75.76, 13.42], label: [96, 20], side: 'left' },
  { id: 'chikmagalur', at: [75.64, 13.13], label: [96, 49], side: 'left' },
  { id: 'manjarabad', at: [75.78, 12.94], label: [96, 78], side: 'left' },
  { id: 'coorg', at: [75.74, 12.43], label: [96, 107], side: 'left' },
  { id: 'wayanad', at: [76.08, 11.61], label: [104, 140], side: 'left' },
  { id: 'travancore', at: [76.97, 9.85], label: [140, 212], side: 'left' },
  { id: 'biligiris', at: [77.03, 12.05], label: [268, 66], side: 'right' },
  { id: 'sheveroys', at: [78.21, 11.78], label: [270, 98], side: 'right' },
  { id: 'nilgiris', at: [76.79, 11.35], label: [276, 134], side: 'right' },
  { id: 'pulneys', at: [77.49, 10.24], label: [256, 172], side: 'right' },
  { id: 'anamalais', at: [76.95, 10.33], label: [226, 210], side: 'right' },
];

const EAST_PINS: readonly Pin[] = [
  { id: 'koraput', at: [82.71, 18.81], label: [84, 26], side: 'left' },
  { id: 'araku', at: [82.87, 18.33], label: [84, 58], side: 'left' },
];

/** The coast as a closed land shape: the points, then round by the panel's inland corner. */
function landPath(
  points: readonly (readonly [number, number])[],
  project: Project,
  inland: string,
): string {
  const [first, ...rest] = points.map(([lon, lat]) =>
    project(lon, lat)
      .map((n) => n.toFixed(1))
      .join(' '),
  );
  return `M${first} L${rest.join(' L')} ${inland} Z`;
}

const SOUTH_LAND = landPath(SOUTH_COAST, south, '');
const EAST_LAND = landPath(EAST_COAST, east, 'L-20 200 L-20 -60');

export interface RegionMapProps {
  stamped: ReadonlySet<CoffeeRegionId>;
  /** The address's query, kept on the links. */
  search?: string;
}

export function RegionMap({ stamped, search = '' }: RegionMapProps) {
  return (
    <div aria-hidden="true" className="mx-auto flex max-w-110 flex-col gap-2">
      <svg
        viewBox="0 0 360 276"
        className="block w-full rounded-md bg-chip/50"
        data-testid="map-south"
      >
        <path d={SOUTH_LAND} className="fill-surface stroke-text-muted/50" strokeWidth={1} />
        {SOUTH_PINS.map((pin) => (
          <MapPin
            key={pin.id}
            pin={pin}
            project={south}
            stamped={stamped.has(pin.id)}
            search={search}
          />
        ))}
      </svg>
      <div className="grid grid-cols-2 gap-2">
        <svg viewBox="0 0 176 88" className="block w-full rounded-md bg-chip/50">
          <path d={EAST_LAND} className="fill-surface stroke-text-muted/50" strokeWidth={1} />
          {EAST_PINS.map((pin) => (
            <MapPin
              key={pin.id}
              pin={pin}
              project={east}
              stamped={stamped.has(pin.id)}
              search={search}
            />
          ))}
        </svg>
        <svg viewBox="0 0 176 88" className="block w-full rounded-md bg-surface">
          <rect
            x="0.5"
            y="0.5"
            width="175"
            height="87"
            rx="11"
            className="fill-none stroke-border"
          />
          <text x="16" y="66" className="fill-text-muted text-[11px]">
            Seven northeastern states
          </text>
          <MapPin
            pin={{ id: 'brahmaputra', at: [0, 0], label: [32, 38], side: 'right' }}
            project={() => [20, 38]}
            stamped={stamped.has('brahmaputra')}
            search={search}
          />
        </svg>
      </div>
    </div>
  );
}

function MapPin({
  pin,
  project,
  stamped,
  search,
}: {
  pin: Pin;
  project: Project;
  stamped: boolean;
  search: string;
}) {
  const [x, y] = project(...pin.at);
  const [lx, ly] = pin.label;
  const right = pin.side === 'right';
  const { name } = regionById(pin.id);
  return (
    <Link
      to={{ pathname: `/passport/${pin.id}`, search }}
      tabIndex={-1}
      data-region={pin.id}
      data-stamped={stamped}
    >
      {/* The tap area: 28 map units tall, so names never share one. */}
      <rect
        x={right ? lx - 4 : lx - 96}
        y={ly - 14}
        width={100}
        height={28}
        className="fill-transparent"
      />
      <line
        x1={x}
        y1={y}
        x2={right ? lx - 3 : lx + 3}
        y2={ly}
        className="stroke-text-muted/60"
        strokeWidth={0.75}
      />
      <circle
        cx={x}
        cy={y}
        r={stamped ? 6.5 : 3.5}
        className={stamped ? 'fill-text stroke-surface' : 'fill-surface stroke-text-muted'}
        strokeWidth={1.5}
      />
      {stamped ? (
        <path
          d={`M${x - 2.6} ${y + 0.2} l1.8 1.9 l3.4 -3.9`}
          className="fill-none stroke-surface"
          strokeWidth={1.5}
        />
      ) : null}
      <text
        x={lx}
        y={ly}
        dominantBaseline="central"
        textAnchor={right ? 'start' : 'end'}
        className={cn('text-[12px]', stamped ? 'fill-text font-bold' : 'fill-text-muted')}
      >
        {name}
      </text>
    </Link>
  );
}
