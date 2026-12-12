import { describe, expect, it } from 'vitest';

import type { Bag, LogEntry } from '../contracts';
import { FIXTURE_TODAY, bags6, logSample } from '../fixtures';
import { bagState, dosesLeft, gramsLeft } from './stock';

const T = '2026-12-01T07:00:00+05:30';

function bag(fields: Partial<Bag> = {}): Bag {
  return {
    id: 'bag-a',
    createdAt: T,
    updatedAt: T,
    name: 'Bag A',
    gramsTotal: 250,
    doseGrams: 15,
    rank: 1,
    methodIds: [],
    freshness: { restDays: 7, peakEndDay: 28, fadeEndDay: 45, floor: 0.3 },
    storage: 'open',
    frozenDays: 0,
    status: 'in_rotation',
    roastDate: '2026-12-01',
    ...fields,
  };
}

const base = (id: string, at: string) => ({ id, createdAt: at, updatedAt: at, at });
const brewed = (id: string, at: string, grams = 15, bagId = 'bag-a'): LogEntry => ({
  ...base(id, at),
  type: 'brewed',
  bagId,
  date: at.slice(0, 10),
  slot: 0,
  grams,
});
const unbrewed = (id: string, at: string, brewedEntryId: string): LogEntry => ({
  ...base(id, at),
  type: 'unbrewed',
  brewedEntryId,
});
const corrected = (id: string, at: string, g: number): LogEntry => ({
  ...base(id, at),
  type: 'grams_corrected',
  bagId: 'bag-a',
  gramsLeft: g,
});
const finished = (id: string, at: string): LogEntry => ({
  ...base(id, at),
  type: 'finished',
  bagId: 'bag-a',
});

describe('gramsLeft', () => {
  it('ignores a taken-back finish, whichever way the brew and its finish sort', () => {
    // The brew that emptied the bag and its auto-finish share `at`; ids decide their order.
    const at = '2026-12-14T08:00:00+05:30';
    const later = '2026-12-14T08:00:05+05:30';
    const small = { gramsTotal: 15, status: 'in_rotation' as const };
    for (const [b, f] of [
      ['e-1', 'e-2'],
      ['e-2', 'e-1'],
    ] as const) {
      const log = [brewed(b, at), finished(f, at), unbrewed('e-3', later, b)];
      expect(gramsLeft(bag(small), log)).toBe(15);
    }
  });

  it('starts at gramsTotal with an empty log', () => {
    expect(gramsLeft(bag(), [])).toBe(250);
  });

  it('subtracts each brew', () => {
    const log = [
      brewed('1', '2026-12-02T07:00:00+05:30'),
      brewed('2', '2026-12-03T07:00:00+05:30', 18),
    ];
    expect(gramsLeft(bag(), log)).toBe(217);
  });

  it('ignores other bags and other entry types', () => {
    const log: LogEntry[] = [
      brewed('1', '2026-12-02T07:00:00+05:30', 15, 'bag-b'),
      { ...base('2', T), type: 'bag_added', bagId: 'bag-a', grams: 250 },
      { ...base('3', T), type: 'rated', bagId: 'bag-a', date: '2026-12-02', thumbs: 'up' },
      { ...base('4', T), type: 'storage_changed', bagId: 'bag-a', from: 'sealed', to: 'open' },
      {
        ...base('5', T),
        type: 'swapped',
        date: '2026-12-02',
        slot: 0,
        recommendedBagId: 'bag-a',
        chosenBagId: 'bag-b',
      },
    ];
    expect(gramsLeft(bag(), log)).toBe(250);
  });

  describe('unbrewed', () => {
    it('adds back the grams of the brew it names', () => {
      const log = [
        brewed('1', '2026-12-02T07:00:00+05:30', 15),
        brewed('2', '2026-12-03T07:00:00+05:30', 18),
        unbrewed('3', '2026-12-03T07:01:00+05:30', '2'),
      ];
      expect(gramsLeft(bag(), log)).toBe(235);
    });

    it('is ignored when the brew is missing', () => {
      expect(gramsLeft(bag(), [unbrewed('3', T, 'nope')])).toBe(250);
    });

    it('is ignored when the brew was already undone', () => {
      const log = [
        brewed('1', '2026-12-02T07:00:00+05:30'),
        unbrewed('2', '2026-12-02T07:01:00+05:30', '1'),
        unbrewed('3', '2026-12-02T07:02:00+05:30', '1'),
      ];
      expect(gramsLeft(bag(), log)).toBe(250);
    });

    it('is ignored when it comes before the brew it names', () => {
      const log = [
        unbrewed('2', '2026-12-02T06:00:00+05:30', '1'),
        brewed('1', '2026-12-02T07:00:00+05:30'),
      ];
      expect(gramsLeft(bag(), log)).toBe(235);
    });

    it('does not count for a brew of another bag', () => {
      const log = [
        brewed('1', '2026-12-02T07:00:00+05:30', 15, 'bag-b'),
        unbrewed('2', '2026-12-02T07:01:00+05:30', '1'),
      ];
      expect(gramsLeft(bag(), log)).toBe(250);
    });
  });

  describe('grams_corrected', () => {
    it('sets the running value, and later brews subtract from it', () => {
      const log = [
        brewed('1', '2026-12-02T07:00:00+05:30'),
        corrected('2', '2026-12-03T07:00:00+05:30', 100),
        brewed('3', '2026-12-04T07:00:00+05:30'),
      ];
      expect(gramsLeft(bag(), log)).toBe(85);
    });

    it('lets an undo after it add the grams back', () => {
      const log = [
        brewed('1', '2026-12-02T07:00:00+05:30'),
        corrected('2', '2026-12-03T07:00:00+05:30', 100),
        unbrewed('3', '2026-12-04T07:00:00+05:30', '1'),
      ];
      expect(gramsLeft(bag(), log)).toBe(115);
    });
  });

  it('finished sets 0 while the bag is finished', () => {
    expect(gramsLeft(bag({ status: 'finished' }), [finished('1', T)])).toBe(0);
  });

  it('never goes below 0', () => {
    const log = Array.from({ length: 20 }, (_, i) =>
      brewed(
        `b${String(i).padStart(2, '0')}`,
        `2026-12-02T07:${String(i).padStart(2, '0')}:00+05:30`,
      ),
    );
    expect(gramsLeft(bag(), log)).toBe(0);
  });

  it('keeps an overdraw so an undo restores the true amount, clamping only the result', () => {
    const log = [
      corrected('1', '2026-12-02T07:00:00+05:30', 10),
      brewed('2', '2026-12-02T08:00:00+05:30'),
      unbrewed('3', '2026-12-02T08:01:00+05:30', '2'),
    ];
    expect(gramsLeft(bag(), log)).toBe(10);
  });

  it('walks entries by time, not array order, with id breaking ties', () => {
    const log = [
      brewed('9', '2026-12-04T07:00:00+05:30'),
      corrected('5', '2026-12-03T07:00:00+05:30', 100),
      brewed('1', '2026-12-02T07:00:00+05:30'),
      // Same instant as the correction: id '4' sorts before '5', so the correction wins.
      brewed('4', '2026-12-03T07:00:00+05:30'),
    ];
    expect(gramsLeft(bag(), log)).toBe(85);
  });

  it('compares instants across time zone offsets', () => {
    // 07:00 in India is 01:30 UTC, which is before 02:00 UTC.
    const log = [
      corrected('a', '2026-12-03T02:00:00Z', 100),
      brewed('b', '2026-12-03T07:00:00+05:30'),
    ];
    expect(gramsLeft(bag(), log)).toBe(100);
  });

  it('falls back to text order for timestamps it cannot read', () => {
    const log = [brewed('2', 'later'), corrected('1', 'early', 100)];
    expect(gramsLeft(bag(), log)).toBe(85);
  });

  it('matches the fixture log for rotation6', () => {
    const [b1, b2, b3, , , b6] = bags6 as [Bag, Bag, Bag, Bag, Bag, Bag];
    expect(gramsLeft(b1, logSample)).toBe(175); // five brews
    expect(gramsLeft(b2, logSample)).toBe(250); // resting, never brewed
    expect(gramsLeft(b3, logSample)).toBe(190); // four brews
    expect(gramsLeft(b6, logSample)).toBe(205); // three brews, one undone and redone
  });
});

describe('dosesLeft', () => {
  it('is floor(grams / doseGrams)', () => {
    expect(dosesLeft(bag(), 250)).toBe(16);
    expect(dosesLeft(bag(), 45)).toBe(3);
    expect(dosesLeft(bag(), 14.9)).toBe(0);
    expect(dosesLeft(bag({ doseGrams: 0.1 }), 0.3)).toBe(3);
  });

  it('is 0 for no grams or a non-positive dose', () => {
    expect(dosesLeft(bag(), 0)).toBe(0);
    expect(dosesLeft(bag({ doseGrams: 0 }), 100)).toBe(0);
  });
});

describe('bagState', () => {
  it('bundles grams, doses and age', () => {
    const b1 = bags6[0] as Bag;
    expect(bagState(b1, logSample, FIXTURE_TODAY)).toEqual({
      bag: b1,
      gramsLeft: 175,
      dosesLeft: 11,
      ageDays: 16,
    });
  });
});
