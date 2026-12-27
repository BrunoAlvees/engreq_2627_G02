// REST client for the management KPIs (US7). Types mirror the JSON of the backend.
// AMAPs and periods are read with the US2 client (subscriptionPeriods/api.ts).
import type { Quantity } from '../catalogue/api.ts'
import { ApiError } from '../shared/apiError.ts'

export interface Money {
  cents: number
  currency: 'EUR'
}
export interface KpiDate {
  id: string
  date: string // YYYY-MM-DD
}
export interface SubscribedAverage {
  subscribed: Money
  coProducers: number
  average: Money | null // null when nobody subscribed
}
export interface PeriodKpis {
  periodId: string
  deliveryDates: KpiDate[]
  // K1: value delivered per producer, per delivery and per period
  deliveredByProducer: {
    producer: { id: string; name: string }
    byDelivery: { deliveryDate: KpiDate; delivered: Money; recorded: boolean }[]
    period: Money
  }[]
  // K2: average value subscribed per co-producer, per delivery and per period
  averageByDelivery: (SubscribedAverage & { deliveryDate: KpiDate })[]
  averageOverPeriod: SubscribedAverage
  // K8 (Sprint 2): sales per producer (subscribed value), share of the total and value per delivery
  salesByProducer: {
    producer: { id: string; name: string }
    sales: Money
    sharePercent: number
    deliveries: number
    salesPerDelivery: Money | null
  }[]
  salesTotal: Money
}

// K6 (Sprint 2): quantity per product (baskets broken into products) and value through simple offers; baskets apart.
export interface ProductKpis {
  periodId: string
  products: { product: { id: string; name: string }; producer: { id: string; name: string }; quantity: Quantity; simpleOffersValue: Money }[]
  baskets: { basket: { id: string; name: string }; producer: { id: string; name: string }; delivered: number; value: Money }[]
}
// K7 (Sprint 2): the AMAP's co-producers, current and past, and the average time they stayed.
export interface CoProducerStay {
  coProducers: number
  current: number
  left: number
  averageDays: number | null
}

async function call<T>(path: string): Promise<T> {
  const res = await fetch(`/api${path}`)
  const data = await res.json().catch(() => ({}))
  // 502-504: the server is restarting (deploy) or not answering, as in the other screens.
  const fallback = res.status >= 502 && res.status <= 504 ? 'UNAVAILABLE' : 'UNKNOWN'
  if (!res.ok) throw new ApiError(data?.error?.code ?? fallback, data?.error?.message ?? `Request failed (${res.status})`)
  return data as T
}

export const kpisApi = {
  forPeriod: (periodId: string) => call<PeriodKpis>(`/subscription-periods/${encodeURIComponent(periodId)}/kpis`),
  products: (periodId: string) => call<ProductKpis>(`/subscription-periods/${encodeURIComponent(periodId)}/kpis/products`),
  coProducerStay: (amapId: string) => call<CoProducerStay>(`/amaps/${encodeURIComponent(amapId)}/kpis/co-producer-stay`),
}
