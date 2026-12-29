// REST client for US8 – basket composition on each delivery date. Types mirror the JSON of the backend
// (src/domain/basketComposition.ts). Farms, AMAPs, periods and offers are read with the US1/US2/US3 clients.
import { ApiError } from '../shared/apiError.ts'

export { ApiError }

export interface Quantity {
  amount: number
  unit: string
}
export interface CompositionLine {
  productId: string
  productName: string
  quantity: Quantity
}
// The composition of one basket on one delivery date: its own, or the catalogue one (own = false).
export interface DateComposition {
  basket: { id: string; name: string }
  deliveryDate: { id: string; date: string } // YYYY-MM-DD
  own: boolean
  lines: CompositionLine[]
  publishedAt: string | null // when the subscribers were last told
  changedSincePublication: boolean // changed after it was published: publish again to tell them
  delivered: boolean // can no longer change
}
export interface Notification {
  coProducerId: string
  coProducerName: string
  status: 'SENT' | 'FAILED'
  reason?: 'NO_EMAIL_ADDRESS' | 'SEND_ERROR'
}
export interface DeliveredProduct {
  deliveryDate: { id: string; date: string }
  productId: string
  productName: string
  quantity: Quantity
}
export interface LineInput {
  productId: string
  quantity: Quantity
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
const base = (producerId: string, offerId: string) => `/producers/${e(producerId)}/period-offers/${e(offerId)}/basket-compositions`

export const compositionsApi = {
  list: (producerId: string, offerId: string) => call<{ compositions: DateComposition[] }>('GET', base(producerId, offerId)),
  define: (producerId: string, offerId: string, basketId: string, dateId: string, lines: LineInput[]) =>
    call<DateComposition>('PUT', `${base(producerId, offerId)}/${e(basketId)}/${e(dateId)}`, { lines }),
  publish: (producerId: string, offerId: string, basketId: string, dateId: string) =>
    call<{ composition: DateComposition; notifications: Notification[] }>('POST', `${base(producerId, offerId)}/${e(basketId)}/${e(dateId)}/publication`),
  restore: (producerId: string, offerId: string, basketId: string, dateId: string) =>
    call<DateComposition>('DELETE', `${base(producerId, offerId)}/${e(basketId)}/${e(dateId)}`),
  subscribed: (producerId: string, periodId: string) =>
    call<{ products: DeliveredProduct[] }>('GET', `/producers/${e(producerId)}/subscription-periods/${e(periodId)}/subscribed-products`),
  delivered: (producerId: string, periodId: string) =>
    call<{ products: DeliveredProduct[] }>('GET', `/producers/${e(producerId)}/subscription-periods/${e(periodId)}/delivered-products`),
  ofSubscription: (subscriptionId: string) =>
    call<{ compositions: DateComposition[] }>('GET', `/subscriptions/${e(subscriptionId)}/basket-compositions`),
}
