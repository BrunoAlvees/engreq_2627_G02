// REST client for the management KPIs (US7). Types mirror the JSON of the backend.
// AMAPs and periods are read with the US2 client (subscriptionPeriods/api.ts).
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
}
