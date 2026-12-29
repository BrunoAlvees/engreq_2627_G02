import { describe, expect, it } from 'vitest'
import { withAgreedPrices } from './agreedPrices.ts'
import type { FarmOffer, Subscription } from './api.ts'

const price = (cents: number) => ({ cents, currency: 'EUR' as const })
const farm = {
  periodOfferId: 'o1',
  items: [
    { offerKind: 'composite', offerId: 'basket', referencePrice: price(1000) },
    { offerKind: 'simple', offerId: 'eggs', referencePrice: price(300) },
  ],
} as unknown as FarmOffer
const mine = [{ periodOfferId: 'o1', lines: [{ offerKind: 'composite', offerId: 'basket', referencePrice: price(800) }] }] as unknown as Subscription[]

describe('US4: prices on the subscription form', () => {
  it('shows the agreed price for what is subscribed and the current one for the rest', () => {
    expect(withAgreedPrices([farm], mine)[0].items.map((i) => i.referencePrice.cents)).toEqual([800, 300])
  })
  it('shows the current prices to someone who has not subscribed', () => {
    expect(withAgreedPrices([farm], [])[0].items.map((i) => i.referencePrice.cents)).toEqual([1000, 300])
  })
})
