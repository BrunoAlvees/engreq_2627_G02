import { describe, expect, it } from 'vitest'
import { formatPercent, formatStay } from './format.ts'

// US7 Sprint 2: the manager reads K7 (AC-K7) and K8 (AC-K8) in their language.
describe('formatStay and formatPercent', () => {
  it('writes the average stay in days and about how many months', () => {
    expect(formatStay(61.3, 'pt')).toBe('61,3 dias (≈ 2 meses)')
    expect(formatStay(365, 'en')).toBe('365 days (≈ 12 months)')
  })

  it('writes a share with one decimal and the decimal comma in Portuguese, as each locale writes percentages', () => {
    expect(formatPercent(77.7, 'pt')).toBe('77,7%')
    expect(formatPercent(22.3, 'en')).toBe('22.3%')
  })
})
