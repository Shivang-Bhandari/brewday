import { describe, expect, it } from 'vitest';

import { longDate, methodAndDose, plural, stockLine, warningTexts, weekday } from './words';

const TODAY = '2026-12-14';
const TOMORROW = '2026-12-15';
const names = (id: string) => (id === 'b1' ? 'Kenya AA' : undefined);

describe('words', () => {
  it('formats dates, doses and stock', () => {
    expect(weekday('2026-12-16')).toBe('Wednesday');
    expect(longDate(TODAY)).toMatch(/^Monday,? 14 Dec$/);
    expect(plural(1, 'dose')).toBe('1 dose');
    expect(plural(2, 'dose')).toBe('2 doses');
    expect(methodAndDose('AeroPress', 15)).toBe('AeroPress, 15 g');
    expect(methodAndDose(undefined, 15)).toBe('15 g');
    expect(stockLine(235, 15)).toBe('235 g left, 15 doses');
  });

  it('words each warning plainly and groups runs_out and no_time', () => {
    expect(
      warningTexts(
        [
          { type: 'will_go_stale', bagId: 'b1', dosesWasted: 3 },
          { type: 'will_go_stale', bagId: 'gone', dosesWasted: 1 },
          { type: 'runs_out', date: '2026-12-17' },
          { type: 'runs_out', date: '2026-12-18' },
          { type: 'no_time', date: TOMORROW, slot: 0 },
          { type: 'no_time', date: TOMORROW, slot: 1 },
          { type: 'no_time', date: '2026-12-16', slot: 0 },
          { type: 'small_rotation', bagCount: 1 },
        ],
        TODAY,
        TOMORROW,
        names,
      ),
    ).toEqual([
      { text: 'Kenya AA will pass its best with about 3 doses still in the bag.', link: 'plan' },
      {
        text: 'One of your coffees will pass its best with about 1 dose still in the bag.',
        link: 'plan',
      },
      { text: 'There is no coffee left to plan from Thursday on.', link: 'stock' },
      {
        text: 'None of your brew methods fits the time set for tomorrow and Wednesday.',
        link: 'plan',
      },
      {
        text: 'With one coffee there is little to plan. Add another when you have one.',
        link: 'stock',
      },
    ]);
  });

  it('names a single day and the empty rotation', () => {
    expect(
      warningTexts(
        [
          { type: 'runs_out', date: TODAY },
          { type: 'no_time', date: TODAY, slot: 0 },
          { type: 'small_rotation', bagCount: 0 },
        ],
        TODAY,
        TOMORROW,
        names,
      ).map((w) => w.text),
    ).toEqual([
      'There is no coffee left to plan for today.',
      'None of your brew methods fits the time set for today.',
      'There are no coffees in your rotation.',
    ]);
  });
});
