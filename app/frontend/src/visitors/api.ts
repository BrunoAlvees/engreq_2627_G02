// REST client for US10: what a visitor reads without signing in (GET /api/public/...). Types mirror the backend JSON.
import { ApiError } from '../shared/apiError.ts'
import type { Region } from './regions.ts'

export interface PublicPeriod {
  start: string // YYYY-MM-DD
  end: string
  subscriptionDeadline: string | null
  subscriptionsOpen: boolean // false once the subscription deadline has passed
  deliveryDates: string[]
}
export interface PublicAmap {
  id: string
  name: string
  region: Region | null
  period: PublicPeriod
  producers: { id: string; name: string }[]
}
export interface PublicItem {
  offerKind: 'simple' | 'composite'
  offerId: string
  name: string
  description: string
  photoUrl: string
  packaging: { amount: number; unit: string } | null // a simple offer's content; null for a basket
  referencePrice: { cents: number; currency: 'EUR' }
  deliveryDates: string[]
}
export interface PublicProducer {
  id: string
  name: string
  photoUrl: string | null
  items: PublicItem[]
}
export type PublicAmapOffer = Omit<PublicAmap, 'producers'> & { producers: PublicProducer[] }

async function get<T>(path: string): Promise<T> {
  const res = await fetch(`/api${path}`)
  const data = await res.json().catch(() => ({}))
  const fallback = res.status >= 502 && res.status <= 504 ? 'UNAVAILABLE' : 'UNKNOWN'
  if (!res.ok) throw new ApiError(data?.error?.code ?? fallback, data?.error?.message ?? `Request failed (${res.status})`)
  return data as T
}

export const visitorApi = {
  // AC1, AC2: the active AMAPs, of one region when given.
  amaps: (region?: Region) => get<PublicAmap[]>(`/public/amaps${region ? `?region=${region}` : ''}`),
  // AC3: one active AMAP with its producers and their offer.
  amap: (id: string) => get<PublicAmapOffer>(`/public/amaps/${encodeURIComponent(id)}`),
}
