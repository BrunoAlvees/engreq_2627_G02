import { describe, expect, it } from 'vitest';
import { addMonths, CalendarDate, monthlyInstalmentsBy } from '../src/domain/calendarDate.js';

// US3/US4 monthly instalments (D18): due dates the same day of each following month, never after the period's end.
const d = (s: string) => CalendarDate.parse(s, 'date');

describe('addMonths', () => {
  it.each([
    ['2027-01-12', 1, '2027-02-12'],
    ['2027-01-31', 1, '2027-02-28'], // no 31 February: the last day of the month
    ['2028-01-31', 1, '2028-02-29'], // leap year
    ['2027-01-31', 2, '2027-03-31'], // counted from the first date, not from 28/02
    ['2027-12-15', 1, '2028-01-15'], // into the next year
    ['2027-11-30', 3, '2028-02-29'],
  ])('%s + %i month(s) = %s', (from, n, expected) => {
    expect(addMonths(d(from), n).toString()).toBe(expected);
  });
});

describe('monthlyInstalmentsBy', () => {
  it.each([
    ['2027-01-12', '2027-06-30', 6],
    ['2027-01-31', '2027-04-30', 4], // 31/01, 28/02, 31/03, 30/04
    ['2027-12-15', '2028-02-14', 2], // 15/12, 15/01 (15/02 is after the end)
    ['2027-06-30', '2027-06-30', 1], // first delivery on the last day: one instalment
  ])('from %s to %s: %i', (first, last, expected) => {
    expect(monthlyInstalmentsBy(d(first), d(last))).toBe(expected);
  });
});
