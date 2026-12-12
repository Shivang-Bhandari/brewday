import { describe, expect, it } from 'vitest';

import { isIosSafariInBrowser } from './platform';
import { dayLabel, warningMessages, weekdayName, weekdayShort } from './wording';

const bags = [
  { id: 'b1', name: 'Kenya AA' },
  { id: 'b2', name: 'Huila' },
];

describe('day words', () => {
  it('names days from the calendar date alone', () => {
    expect(weekdayName('2026-12-14')).toBe('Monday');
    expect(weekdayShort('2026-12-20')).toBe('SUN');
    expect(dayLabel('2026-12-17')).toBe('Thursday 17 December');
    expect(dayLabel('2027-01-01')).toBe('Friday 1 January');
  });
});

describe('warningMessages', () => {
  it('says nothing when there is nothing to say', () => {
    expect(warningMessages([], bags)).toEqual([]);
  });

  it('names one coffee that will pass its best, and counts several', () => {
    expect(warningMessages([{ type: 'will_go_stale', bagId: 'b1', dosesWasted: 3 }], bags)).toEqual(
      [{ key: 'stale', text: 'Kenya AA will pass its best before you finish it.' }],
    );
    expect(
      warningMessages(
        [
          { type: 'will_go_stale', bagId: 'b1', dosesWasted: 3 },
          { type: 'will_go_stale', bagId: 'b2', dosesWasted: 1 },
          { type: 'will_go_stale', bagId: 'b2', dosesWasted: 1 },
        ],
        bags,
      )[0]?.text,
    ).toBe('Two of your coffees will pass their best before you finish them.');
  });

  it('groups empty and short days into one line each', () => {
    const one = warningMessages([{ type: 'runs_out', date: '2026-12-17' }], bags);
    expect(one[0]?.text).toBe(
      'There is no coffee to plan for Thursday yet. Another coffee would fill it.',
    );
    const many = warningMessages(
      [
        { type: 'runs_out', date: '2026-12-18' },
        { type: 'runs_out', date: '2026-12-17' },
        { type: 'no_time', date: '2026-12-15', slot: 0 },
      ],
      bags,
    );
    expect(many.map((m) => m.text)).toEqual([
      'Two days have no coffee to plan yet. Another coffee would fill them.',
      'Tuesday has less time than your quickest brew method takes.',
    ]);
    expect(
      warningMessages(
        [
          { type: 'no_time', date: '2026-12-15', slot: 0 },
          { type: 'no_time', date: '2026-12-16', slot: 0 },
        ],
        bags,
      )[0]?.text,
    ).toBe('Two days have less time than your quickest brew method takes.');
  });

  it('offers more coffees for a small rotation', () => {
    expect(warningMessages([{ type: 'small_rotation', bagCount: 1 }], bags)).toEqual([
      {
        key: 'small_rotation',
        text: 'With one coffee there is little to sort. Add another and Brewday can start rotating them.',
        offerMore: true,
      },
    ]);
  });

  it('never blames: no "you skipped", "streak" or "should"', () => {
    const all = warningMessages(
      [
        { type: 'will_go_stale', bagId: 'b1', dosesWasted: 3 },
        { type: 'runs_out', date: '2026-12-17' },
        { type: 'no_time', date: '2026-12-15', slot: 0 },
        { type: 'small_rotation', bagCount: 1 },
      ],
      bags,
    )
      .map((m) => m.text)
      .join(' ');
    expect(all).not.toMatch(/skipp|streak|should|forgot|missed/i);
  });
});

describe('isIosSafariInBrowser', () => {
  const iPhone =
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
  const mac =
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15';

  it('is true for iPhone Safari in the browser only', () => {
    expect(isIosSafariInBrowser({ userAgent: iPhone, standalone: false })).toBe(true);
    expect(isIosSafariInBrowser({ userAgent: iPhone, standalone: true })).toBe(false);
    expect(isIosSafariInBrowser({ userAgent: iPhone })).toBe(false);
  });

  it('counts an iPad that reports a Mac, but not a Mac', () => {
    expect(isIosSafariInBrowser({ userAgent: mac, maxTouchPoints: 5, standalone: false })).toBe(
      true,
    );
    expect(isIosSafariInBrowser({ userAgent: mac, maxTouchPoints: 0, standalone: false })).toBe(
      false,
    );
  });

  it('is false for Chrome on iOS', () => {
    expect(
      isIosSafariInBrowser({
        userAgent: iPhone.replace('Version/18.0', 'CriOS/131.0'),
        standalone: false,
      }),
    ).toBe(false);
  });
});
