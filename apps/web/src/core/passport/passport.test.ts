import { describe, expect, it } from 'vitest';

import { COFFEE_REGION_IDS, type Bag, type DayPlan, type LogEntry } from '../../contracts';
import {
  brewedCups,
  COFFEE_REGIONS,
  hardestCups,
  harvestText,
  KNOWN_ESTATES,
  placeForBag,
  placeFromText,
  recentHarvestYears,
  regionStamps,
  unplacedBags,
} from './index';

const base = { createdAt: '2026-12-01T08:00:00+05:30', updatedAt: '2026-12-01T08:00:00+05:30' };

function bag(id: string, extra: Partial<Bag> = {}): Bag {
  return { ...base, id, name: id, status: 'in_rotation', ...extra } as Bag;
}
function brew(id: string, bagId: string, date: string, slot = 0): LogEntry {
  return {
    ...base,
    id,
    at: `${date}T08:00:00+05:30`,
    type: 'brewed',
    bagId,
    date,
    slot,
    grams: 15,
  };
}
function day(date: string, busyness: DayPlan['busyness'], important = false): DayPlan {
  return { ...base, id: date, date, busyness, important, brewMinutes: 10, source: 'manual' };
}

describe('region and estate data', () => {
  it('has one entry for each region id', () => {
    expect(COFFEE_REGIONS.map((r) => r.id).sort()).toEqual([...COFFEE_REGION_IDS].sort());
  });

  it.each(COFFEE_REGIONS.flatMap((r) => [r.name, ...r.aliases].map((t) => [t, r.id] as const)))(
    '"%s" reads as %s',
    (text, id) => {
      expect(placeFromText(text)?.region).toBe(id);
    },
  );

  it.each(
    KNOWN_ESTATES.flatMap((e) =>
      [...(e.aliasOnly ? [] : [e.name]), ...(e.aliases ?? [])].map(
        (t) => [t, e.name, e.region] as const,
      ),
    ),
  )('"%s" reads as %s in %s', (text, estate, region) => {
    expect(placeFromText(`${text} Washed 250 g`)).toEqual({ region, estate });
  });
});

describe('placeFromText', () => {
  it('ignores case, accents and punctuation', () => {
    expect(placeFromText('ATTIKÁN-estate, natural')?.region).toBe('biligiris');
  });
  it('matches whole words only and stays quiet when unsure', () => {
    expect(placeFromText('Coorgi blend')).toBeUndefined();
    expect(placeFromText('Kenya AA')).toBeUndefined();
    expect(placeFromText('')).toBeUndefined();
    expect(placeFromText('Sandalwood and jasmine notes')).toBeUndefined();
    expect(placeFromText('Badra Balehonnur')).toBeUndefined();
  });
  it('lets a region written out win, except for the hills inside Chikmagalur district', () => {
    expect(placeFromText('Riverdale, Coorg')).toEqual({ region: 'coorg', estate: 'Riverdale' });
    expect(placeFromText('Ratnagiri Estate, Chikmagalur')).toEqual({
      region: 'bababudangiris',
      estate: 'Ratnagiri',
    });
  });
  it('reads a bag by its estate, name and origin', () => {
    expect(placeForBag({ name: 'Monsoon morning', origin: 'Wayanad, Kerala' })).toEqual({
      region: 'wayanad',
    });
  });
});

describe('stamps', () => {
  const bags = [
    bag('a', { region: 'coorg', estate: 'Elkhill', harvestYear: 2025 }),
    bag('b', { region: 'coorg', estate: 'elkhill ', harvestYear: 2024 }),
    bag('c', { region: 'elsewhere' }),
    bag('d'),
    bag('e', { region: 'araku' }),
  ];
  const log: LogEntry[] = [
    brew('3', 'b', '2026-12-12'),
    brew('1', 'a', '2026-12-10'),
    brew('2', 'e', '2026-12-11'),
    { ...base, id: 'u', at: '2026-12-11T09:00:00+05:30', type: 'unbrewed', brewedEntryId: '2' },
    brew('4', 'c', '2026-12-12', 1),
    brew('5', 'd', '2026-12-13'),
  ];
  const days = [day('2026-12-10', 4), day('2026-12-12', 3, true), day('2026-12-13', 3)];

  it('come from brews that stand, merged by region', () => {
    expect(regionStamps(bags, brewedCups(log, days))).toEqual([
      {
        region: 'coorg',
        cups: 2,
        hardCups: 2,
        firstDate: '2026-12-10',
        harvestYears: [2024, 2025],
        estates: ['Elkhill'],
      },
    ]);
  });

  it('rank hard days by weight, then latest first, and leave ordinary days out', () => {
    // 3 and important = 0.8, 4 = 0.75, 3 = 0.5.
    expect(hardestCups(brewedCups(log, days)).map((c) => c.id)).toEqual(['3', '4', '1']);
  });

  it('put an important day before an ordinary one of the same weight', () => {
    const cups = brewedCups(
      [brew('1', 'a', '2026-12-10'), brew('2', 'a', '2026-12-18')],
      [day('2026-12-10', 5, true), day('2026-12-18', 5)],
    );
    expect(hardestCups(cups).map((c) => c.id)).toEqual(['1', '2']);
  });

  it('treats a brew with no day on record as an ordinary day', () => {
    expect(brewedCups([brew('1', 'a', '2026-12-10')], [])[0]).toMatchObject({ hard: false });
  });

  it('lists only bags that do not say where they are from', () => {
    expect(unplacedBags([...bags, bag('f', { name: 'Balur Estate' })])).toEqual([
      { bag: bags[3] },
      {
        bag: bag('f', { name: 'Balur Estate' }),
        guess: { region: 'chikmagalur', estate: 'Balur' },
      },
    ]);
  });
});

describe('crop years', () => {
  it('turn over in October', () => {
    expect(recentHarvestYears('2026-09-30')).toEqual([2025, 2024, 2023]);
    expect(recentHarvestYears('2026-10-01')).toEqual([2026, 2025, 2024]);
  });
  it('read as a season', () => {
    expect(harvestText(2025)).toBe('2025/26');
    expect(harvestText(2099)).toBe('2099/00');
  });
});
