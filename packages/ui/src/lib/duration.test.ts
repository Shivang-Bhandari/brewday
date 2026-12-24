import { describe, expect, it } from 'vitest';

import { clock, parseClock, shortTime, spokenTime } from './duration';

describe('brew times', () => {
  it('shows minutes and seconds, and whole minutes plainly', () => {
    expect(shortTime(2.5)).toBe('2:30 min');
    expect(shortTime(3 + 5 / 60)).toBe('3:05 min');
    expect(shortTime(12)).toBe('12 min');
    expect(clock(720)).toBe('12:00');
  });

  it('says a time in words', () => {
    expect(spokenTime(2.5)).toBe('2 minutes 30 seconds');
    expect(spokenTime(1 + 1 / 60)).toBe('1 minute 1 second');
    expect(spokenTime(5)).toBe('5 minutes');
    expect(spokenTime(0.5)).toBe('30 seconds');
    expect(spokenTime(0)).toBe('0 minutes');
  });

  it.each([
    ['2:30', 150],
    ['2.30', 150],
    ['2,30', 150],
    ['230', 150],
    ['2.5', 150],
    [' 3 ', 180],
    ['12', 720],
    ['3:05', 185],
  ])('reads %s', (typed, seconds) => {
    expect(parseClock(typed)).toBe(seconds);
  });

  it.each(['', 'abc', '2:75', '270', '2:3'])('does not guess at %j', (typed) => {
    expect(parseClock(typed)).toBeNaN();
  });
});
