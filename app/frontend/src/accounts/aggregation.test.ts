import { describe, expect, it } from 'vitest'
import { parseCents, paymentsSaved, suggestedAmount } from './aggregation.ts'

// US5 Sprint 2 (account aggregation): helpers of the "Contas e pagamentos" screen.
describe('AC12 parseCents: the amount of a payment through the AMAP, typed by the manager', () => {
  it('reads euros with a comma or a point, at most two decimals', () => {
    expect(parseCents('15')).toBe(1500)
    expect(parseCents('15,5')).toBe(1550)
    expect(parseCents(' 15.05 ')).toBe(1505)
    expect(parseCents('0,10')).toBe(10)
  })

  it('refuses zero, negative, text and more than two decimals', () => {
    for (const bad of ['', '0', '0,00', '-5', 'abc', '1,234', '1.000,00']) expect(parseCents(bad)).toBeNull()
  })
})

describe('AC12 suggestedAmount: the form starts with what is still to pay or to receive', () => {
  it('in the language of the screen; empty when nothing is owed', () => {
    expect(suggestedAmount(4050, 'pt')).toBe('40,50')
    expect(suggestedAmount(4050, 'en')).toBe('40.50')
    expect(suggestedAmount(0, 'pt')).toBe('')
    expect(suggestedAmount(-200, 'en')).toBe('')
  })
})

describe('AC14 paymentsSaved: payments saved with aggregation', () => {
  it('is the difference, never below zero', () => {
    expect(paymentsSaved({ withAggregation: 5, withoutAggregation: 6 })).toBe(1)
    expect(paymentsSaved({ withAggregation: 2, withoutAggregation: 1 })).toBe(0)
  })
})
