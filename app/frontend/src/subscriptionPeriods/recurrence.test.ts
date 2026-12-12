import { describe, expect, it } from 'vitest'
import { endAfterMonths, firstWeekday, repeatedDates } from './recurrence.ts'

// The period form's helpers (Bruno, 09/12; reviewed by Liane, 12/12).
describe('endAfterMonths: the end of a period of N months', () => {
  it('is the day before the same day N months later', () => {
    expect(endAfterMonths('2027-01-01', 6)).toBe('2027-06-30')
    expect(endAfterMonths('2027-03-15', 3)).toBe('2027-06-14')
    expect(endAfterMonths('2027-12-01', 1)).toBe('2027-12-31')
  })

  it('is the last day of the month when that month has no such day (no jump into the next month)', () => {
    expect(endAfterMonths('2027-08-31', 6)).toBe('2028-02-29')
    expect(endAfterMonths('2027-01-31', 1)).toBe('2027-02-28')
    expect(endAfterMonths('2027-03-31', 6)).toBe('2027-09-30')
    expect(endAfterMonths('2028-02-29', 12)).toBe('2029-02-28')
  })
})

describe('repeated delivery dates', () => {
  it('starts on the first chosen weekday on or after the period start', () => {
    expect(firstWeekday('2027-01-01', 2)).toBe('2027-01-05') // 01/01/2027 is a Friday; Tuesday 05/01
  })

  it('repeats every N weeks until the end, both included', () => {
    expect(repeatedDates('2027-01-05', '2027-02-02', 2)).toEqual(['2027-01-05', '2027-01-19', '2027-02-02'])
  })
})
