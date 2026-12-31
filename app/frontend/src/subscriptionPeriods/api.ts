// REST client for the subscription periods (US2). Types mirror the JSON of the backend.
import { type Lang, locale } from '../i18n/language.ts'
import { ApiError } from '../shared/apiError.ts'
import type { Region } from '../visitors/regions.ts'

export { ApiError }

export interface AMAP {
  id: string
  name: string
  region?: Region | null // US10: the district of its delivery place (provisional), set by the FAIR administrator
}
export interface DeliveryDate {
  id: string
  periodId: string
  date: string // YYYY-MM-DD
}
// A farm (domain class Producer) with its contact email, used to notify it (proposal P6).
export interface Producer {
  id: string
  name: string
  email: string | null
  photoUrl?: string | null // photo or logo of the farm (FAIR screen, 09/12)
}
// A producer linked to the AMAP; only active ones are notified and can make an offer (proposal P6). Task T7 (FR-08):
// a farm applies (APPLIED, with its text) or is invited (INVITED); it is ACTIVE only after the other side accepts.
export type SupplyStatus = 'APPLIED' | 'INVITED' | 'ACTIVE' | 'INACTIVE' | 'REJECTED'
export interface AmapSupplier {
  producer: Producer
  peopleWithAccount?: number
  status: SupplyStatus
  active: boolean
  application: string | null
  rejectionReason?: string | null
}
export type PeriodStatus = 'DRAFT' | 'OPEN'
export interface SubscriptionPeriod {
  id: string
  amapId: string
  start: string // YYYY-MM-DD
  end: string
  status: PeriodStatus
  deliveryDates: DeliveryDate[]
  subscriptionDeadline?: string // FR-17 (Bruno, 10/12), set with subscriptions/SubscriptionDeadline.tsx
}
export interface NotificationResult {
  producerId: string
  producerName: string
  channel: 'EMAIL'
  status: 'SENT' | 'FAILED'
  reason?: 'NO_EMAIL_ADDRESS' | 'SEND_ERROR' // only when FAILED (proposal P6)
}
export interface PeriodOpening {
  period: SubscriptionPeriod
  notifications: NotificationResult[]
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
  amaps: () => call<AMAP[]>('GET', '/amaps'),
  createAmap: (name: string, region?: Region) => call<AMAP>('POST', '/amaps', { name, region }),
  setAmapRegion: (id: string, region: Region | null) => call<AMAP>('PUT', `/amaps/${id}/region`, { region }), // US10
  periods: (amapId: string) => call<SubscriptionPeriod[]>('GET', `/amaps/${amapId}/subscription-periods`),
  createPeriod: (amapId: string, start: string, end: string) =>
    call<SubscriptionPeriod>('POST', `/amaps/${amapId}/subscription-periods`, { start, end }),
  addDate: (periodId: string, date: string) =>
    call<DeliveryDate>('POST', `/subscription-periods/${periodId}/delivery-dates`, { date }),
  removeDate: (periodId: string, dateId: string) =>
    call<void>('DELETE', `/subscription-periods/${periodId}/delivery-dates/${dateId}`),
  open: (periodId: string) => call<PeriodOpening>('POST', `/subscription-periods/${periodId}/opening`),
  // Correct or delete a draft period (code review D2).
  updatePeriod: (periodId: string, start: string, end: string) =>
    call<SubscriptionPeriod>('PATCH', `/subscription-periods/${periodId}`, { start, end }),
  deletePeriod: (periodId: string) => call<void>('DELETE', `/subscription-periods/${periodId}`),
  // Producers of the AMAP (proposal P6, finding F1 of the persona walkthrough).
  producers: () => call<Producer[]>('GET', '/producers'),
  suppliers: (amapId: string) => call<AmapSupplier[]>('GET', `/amaps/${amapId}/producers`),
  // T7: invite a farm (INVITED), approve its application (ACTIVE), make it inactive or active again (P6).
  setSupplier: (amapId: string, producerId: string, status: SupplyStatus) =>
    call<unknown>('PUT', `/amaps/${amapId}/producers/${producerId}`, { status }),
  rejectSupplier: (amapId: string, producerId: string, reason: string) =>
    call<unknown>('PUT', `/amaps/${amapId}/producers/${producerId}`, { status: 'REJECTED', reason }),
  // T7: withdraw an invitation.
  removeSupplier: (amapId: string, producerId: string) => call<void>('DELETE', `/amaps/${amapId}/producers/${producerId}`),
  setProducerEmail: (producerId: string, email: string | null) =>
    call<Producer>('PATCH', `/producers/${producerId}`, { email }),
  // FAIR screen (09/12): create a farm, or change its name, email and photo.
  createProducer: (farm: { name: string; email: string | null; photoUrl: string | null }) =>
    call<Producer>('POST', '/producers', farm),
  updateProducer: (producerId: string, farm: { name: string; email: string | null; photoUrl: string | null }) =>
    call<Producer>('PATCH', `/producers/${producerId}`, farm),
  amapsOf: (producerId: string) =>
    call<{ amap: AMAP; status: SupplyStatus; active: boolean; application: string | null }[]>('GET', `/producers/${producerId}/amaps`),
  // Whether producers can be notified yet: false until US2 step 5b (code review D1).
  notificationStatus: () => call<{ ready: boolean }>('GET', '/notifications/status'),
}

const utc = (iso: string) => new Date(`${iso}T00:00:00Z`)
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)
const month = (iso: string, lang: Lang) =>
  capital(utc(iso).toLocaleDateString(locale(lang), { month: 'long', timeZone: 'UTC' }))
const year = (iso: string) => iso.slice(0, 4)

// "2027-01-01", "2027-06-30" → "Janeiro – Junho 2027" / "January – June 2027" (as in mockup D14);
// across years: "Julho 2026 – Junho 2027"; inside one month: "Dezembro 2026".
export const periodName = (start: string, end: string, lang: Lang) => {
  if (start.slice(0, 7) === end.slice(0, 7)) return `${month(start, lang)} ${year(start)}`
  return year(start) === year(end)
    ? `${month(start, lang)} – ${month(end, lang)} ${year(end)}`
    : `${month(start, lang)} ${year(start)} – ${month(end, lang)} ${year(end)}`
}

// "2027-01-05" → "TER" / "TUE" (as in mockup D07): the first three letters of the day's name.
export const weekday = (iso: string, lang: Lang) =>
  utc(iso).toLocaleDateString(locale(lang), { weekday: 'long', timeZone: 'UTC' }).slice(0, 3).toUpperCase()
