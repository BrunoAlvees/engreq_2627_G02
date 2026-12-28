// REST client for the producer's offer in a subscription period (US3). Types mirror the JSON of the backend.
import { ApiError } from '../shared/apiError.ts'

export { ApiError }

export type OfferKind = 'simple' | 'composite'

export interface PeriodOfferLine {
  offerKind: OfferKind
  offerId: string
  deliveryDateIds: string[]
}
// When the co-producer pays (D14, 09/12): in full before the first delivery, monthly in instalments, or at each delivery.
export type PaymentSchedule = 'UPFRONT' | 'MONTHLY' | 'PER_DELIVERY'
export interface PaymentOption {
  id: string
  schedule: PaymentSchedule
  instalments: number // MONTHLY: how many; otherwise 1
}
export type PaymentOptionInput = Omit<PaymentOption, 'id'>
export interface PeriodOffer {
  id: string
  producerId: string
  periodId: string
  lines: PeriodOfferLine[]
  paymentOptions: PaymentOption[]
  locked?: boolean // co-producers subscribed: the offer can no longer change
}
// What the producer sends: the options have no id yet.
export interface PeriodOfferInput {
  lines: PeriodOfferLine[]
  paymentOptions: PaymentOptionInput[]
}

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`/api${path}`, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  })
  const data = await res.json().catch(() => ({}))
  // 502-504: the server is restarting (a new version is being installed) or cannot be reached (Bruno, 09/12).
  const fallback = res.status >= 502 && res.status <= 504 ? 'UNAVAILABLE' : 'UNKNOWN'
  if (!res.ok) throw new ApiError(data?.error?.code ?? fallback, data?.error?.message ?? `Request failed (${res.status})`)
  return data as T
}

export const api = {
  list: (producerId: string, periodId: string) =>
    call<PeriodOffer[]>('GET', `/producers/${producerId}/period-offers?periodId=${encodeURIComponent(periodId)}`),
  create: (producerId: string, periodId: string, input: PeriodOfferInput) =>
    call<PeriodOffer>('POST', `/producers/${producerId}/period-offers`, { periodId, ...input }),
  update: (producerId: string, id: string, input: PeriodOfferInput) =>
    call<PeriodOffer>('PUT', `/producers/${producerId}/period-offers/${id}`, input),
}
