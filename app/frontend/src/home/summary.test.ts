import { describe, expect, it } from 'vitest'
import { upcomingDates } from './summary.ts'

const period = (...dates: string[]) => ({ deliveryDates: dates.map((date) => ({ date })) })

describe('home: next delivery dates', () => {
  it('keeps today and later, soonest first, up to the maximum', () => {
    const periods = [period('2027-01-17', '2026-12-01'), period('2027-01-03', '2026-12-30')]
    expect(upcomingDates(periods, '2026-12-30', 2)).toEqual(['2026-12-30', '2027-01-03'])
  })
})
