// REST client for US6 – Delivery Registration. Types mirror the JSON of the backend (src/domain/delivery.ts).
// Farms, AMAPs and periods are read with the US1/US2 clients.
import { ApiError } from '../shared/apiError.ts'

export { ApiError }

export type OfferKind = 'simple' | 'composite'
export interface Quantity {
  amount: number
  unit: string
}
export interface DeliveryDateRef {
  id: string
  date: string // YYYY-MM-DD
}

// One row of the farm's list of deliveries in a period.
export interface DeliverySummary {
  recordable?: boolean // the delivery date has arrived
  deliveryDate: DeliveryDateRef
  coProducers: number
  subscribed: number
  delivered: number | null // null until the delivery is recorded
  changedLines: number
  recorded: boolean
}
export interface DeliveryList {
  periodId: string
  status: 'DRAFT' | 'OPEN'
  deliveries: DeliverySummary[]
}

export interface DeliveryLine {
  subscriptionId: string
  coProducer: { id: string; name: string }
  offerKind: OfferKind
  offerId: string
  name: string
  packaging: Quantity | null // null for a basket
  subscribedQuantity: number
  deliveredQuantity: number | null
}
export interface Delivery {
  periodId: string
  producerId: string
  deliveryDate: DeliveryDateRef
  recorded: boolean
  lines: DeliveryLine[]
}
export interface DeliveredInput {
  subscriptionId: string
  offerKind: OfferKind
  offerId: string
  deliveredQuantity: number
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

const base = (producerId: string, periodId: string) =>
  `/producers/${encodeURIComponent(producerId)}/subscription-periods/${encodeURIComponent(periodId)}/deliveries`

export const deliveriesApi = {
  list: (producerId: string, periodId: string) => call<DeliveryList>('GET', base(producerId, periodId)),
  get: (producerId: string, periodId: string, dateId: string) =>
    call<Delivery>('GET', `${base(producerId, periodId)}/${encodeURIComponent(dateId)}`),
  record: (producerId: string, periodId: string, dateId: string, lines: DeliveredInput[]) =>
    call<Delivery>('PUT', `${base(producerId, periodId)}/${encodeURIComponent(dateId)}`, { lines }),
}
