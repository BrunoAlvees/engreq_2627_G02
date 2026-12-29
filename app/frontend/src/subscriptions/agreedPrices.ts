import type { FarmOffer, Subscription } from './api.ts'

// US4: what is already subscribed keeps its agreed price, so the form shows that price, not today's catalogue one.
export const withAgreedPrices = (farms: FarmOffer[], mine: Subscription[]): FarmOffer[] =>
  farms.map((f) => {
    const lines = mine.find((s) => s.periodOfferId === f.periodOfferId)?.lines ?? []
    return {
      ...f,
      items: f.items.map((item) => {
        const agreed = lines.find((l) => l.offerKind === item.offerKind && l.offerId === item.offerId)
        return agreed ? { ...item, referencePrice: agreed.referencePrice } : item
      }),
    }
  })
