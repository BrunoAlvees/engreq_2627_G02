import { describe, expect, it } from 'vitest';
import { addMonths, CalendarDate, monthlyInstalmentsBy } from '../src/domain/calendarDate.js';
import { instalmentCount } from '../src/domain/periodOffer.js';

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

// The one rule the payment plan and the order form use (review D5): fewer instalments when the first delivery is late.
describe('instalmentCount', () => {
  const monthly = (instalments: number) => ({ id: 'o', schedule: 'MONTHLY' as const, instalments });
  it.each([
    [6, '2027-01-12', 6],
    [6, '2027-02-09', 5], // 09/02 to 09/06: 5 fit before 30/06
    [6, '2027-06-23', 1], // at least one
    [3, '2027-02-09', 3],
  ])('%i monthly instalments from %s in a period ending 30/06/2027: %i', (n, first, expected) => {
    expect(instalmentCount(monthly(n), d(first), d('2027-06-30'))).toBe(expected);
  });
  it('is 1 for upfront and per delivery', () => {
    expect(instalmentCount({ id: 'o', schedule: 'UPFRONT', instalments: 1 }, d('2027-01-12'), d('2027-06-30'))).toBe(1);
  });
});
