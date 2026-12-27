// REST client for US9 – products a co-producer prefers not to receive in a basket (Exclusion) and their substitutes.
// Types mirror the JSON of the backend (src/domain/exclusion.ts).
import { ApiError } from '../shared/apiError.ts'

export { ApiError }

export interface ProductRef {
  id: string
  name: string
}
// One basket of the co-producer's subscription: the farm's products to choose from and the exclusions saved.
export interface BasketExclusions {
  basket: { id: string; name: string }
  products: ProductRef[]
  exclusions: { product: ProductRef; substitutes: ProductRef[] }[]
}
export interface ExclusionInput {
  productId: string
  substituteProductIds: string[]
}
// AC3: who prefers not to receive a product of a composition, with their substitutes.
export interface ExcludedInComposition {
  product: ProductRef
  coProducers: { id: string; name: string; substitutes: ProductRef[] }[]
}
// The farm's view of one period offer (US8 screen): AC4 counts and AC3 per date.
export interface OfferExclusions {
  periodOfferId: string
  baskets: {
    basket: { id: string; name: string }
    counts: { product: ProductRef; coProducers: number }[]
    // excluded: products of that date's composition; subscribersExclusions: any product (for the edit window)
    dates: { deliveryDateId: string; excluded: ExcludedInComposition[]; subscribersExclusions: ExcludedInComposition[] }[]
  }[]
}
// The farm's view of one delivery (US6 screen): per co-producer line with a basket.
export interface DeliveryExclusions {
  lines: { subscriptionId: string; coProducer: { id: string; name: string }; basketId: string; excluded: { product: ProductRef; substitutes: ProductRef[] }[] }[]
}

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`/api${path}`, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  })
  const data = await res.json().catch(() => ({}))
  // 502-504: the server is restarting (deploy) or not answering, as in the other screens.
  const fallback = res.status >= 502 && res.status <= 504 ? 'UNAVAILABLE' : 'UNKNOWN'
  if (!res.ok) throw new ApiError(data?.error?.code ?? fallback, data?.error?.message ?? `Request failed (${res.status})`)
  return data as T
}

const e = encodeURIComponent

export const exclusionsApi = {
  ofSubscription: (subscriptionId: string) => call<{ baskets: BasketExclusions[] }>('GET', `/subscriptions/${e(subscriptionId)}/exclusions`),
  define: (subscriptionId: string, basketId: string, exclusions: ExclusionInput[]) =>
    call<BasketExclusions>('PUT', `/subscriptions/${e(subscriptionId)}/exclusions/${e(basketId)}`, { exclusions }),
  ofPeriodOffer: (producerId: string, offerId: string) =>
    call<OfferExclusions>('GET', `/producers/${e(producerId)}/period-offers/${e(offerId)}/exclusions`),
  ofDelivery: (producerId: string, periodId: string, dateId: string) =>
    call<DeliveryExclusions>('GET', `/producers/${e(producerId)}/subscription-periods/${e(periodId)}/deliveries/${e(dateId)}/exclusions`),
}
