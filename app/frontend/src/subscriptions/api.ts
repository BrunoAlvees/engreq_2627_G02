// REST client for the co-producer's subscriptions (US4). Types mirror the JSON of the backend.
// The co-producer's AMAP periods are read with the US2 client (subscriptionPeriods/api.ts).
import { ApiError } from '../shared/apiError.ts'

export interface Money {
  cents: number
  currency: 'EUR'
}
export type OfferKind = 'simple' | 'composite'
export type PaymentSchedule = 'UPFRONT' | 'MONTHLY' | 'PER_DELIVERY'
export interface PaymentOption {
  id: string
  schedule: PaymentSchedule
  instalments: number
  // MONTHLY, in the offers: how many instalments there really are for each first delivery date (D18, review D5)
  instalmentsByFirstDelivery?: Record<string, number>
}
export interface OfferItem {
  offerKind: OfferKind
  offerId: string
  name: string
  description: string
  photoUrl: string
  packaging: { amount: number; unit: string } | null // simple offers; null for a basket
  referencePrice: Money
  deliveryDateIds: string[]
}
export interface FarmOffer {
  periodOfferId: string
  producer: { id: string; name: string; photoUrl: string | null }
  items: OfferItem[]
  paymentOptions: PaymentOption[]
}
export interface PeriodOffers {
  periodId: string
  status: 'DRAFT' | 'OPEN'
  subscriptionDeadline: string | null // FR-17: last day to subscribe, change or cancel (YYYY-MM-DD)
  deliveryDates: { id: string; date: string }[]
  offers: FarmOffer[]
}
export interface LineInput {
  offerKind: OfferKind
  offerId: string
  deliveryDateId: string
  quantity: number
}
export interface Subscription {
  id: string
  periodId: string
  periodOfferId: string
  producerId: string
  paymentOptionId: string
  lines: (Omit<LineInput, 'quantity'> & { subscribedQuantity: number; deliveredQuantity: number | null; referencePrice: Money; value: Money })[]
  total: Money
  createdAt: string
  // Phase 2: card payments through Stripe (test mode). cardPayments is false when the server has no Stripe key.
  // Plan (Bruno, 10/12): the due dates of the chosen option and what is overdue.
  payment?: PaymentSummary
}
export type InstalmentStatus = 'PAID' | 'PENDING' | 'OVERDUE' | 'DUE'
export interface PaymentSummary {
  total: Money
  paid: Money
  remaining: Money
  pending: Money
  dueNow: Money
  nextDueDate: string | null
  overdue: Money
  plan: { dueDate: string; amount: Money; status: InstalmentStatus }[]
  cardPayments: boolean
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

const enc = encodeURIComponent
export const subscriptionsApi = {
  // FR-17 (AMAP management): set or remove (null) the period's subscription deadline.
  setDeadline: (periodId: string, date: string | null) =>
    call<{ subscriptionDeadline?: string }>('PUT', `/subscription-periods/${enc(periodId)}/subscription-deadline`, { date }),
  offers: (periodId: string) => call<PeriodOffers>('GET', `/subscription-periods/${enc(periodId)}/period-offers`),
  mine: (periodId: string) => call<Subscription[]>('GET', `/subscription-periods/${enc(periodId)}/my-subscriptions`),
  subscribe: (periodId: string, body: { periodOfferId: string; paymentOptionId: string; lines: LineInput[] }) =>
    call<Subscription>('POST', `/subscription-periods/${enc(periodId)}/subscriptions`, body),
  change: (id: string, body: { paymentOptionId: string; lines: LineInput[] }) => call<Subscription>('PUT', `/subscriptions/${enc(id)}`, body),
  cancel: (id: string) => call<void>('DELETE', `/subscriptions/${enc(id)}`),
  // Phase 2: start a Stripe Checkout for the amount due now; record it when back from Stripe.
  checkout: (id: string, scope: 'NEXT' | 'ALL' = 'NEXT') =>
    call<{ checkoutUrl: string; amount: Money }>('POST', `/subscriptions/${enc(id)}/checkout`, { scope }),
  confirmPayment: (id: string, checkoutSessionId: string) =>
    call<{ id: string; amount: Money; status: 'PAID' | 'PENDING' }>('POST', `/subscriptions/${enc(id)}/payments`, { checkoutSessionId }),
}
