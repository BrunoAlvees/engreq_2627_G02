// REST client for the subscription periods (US2). Types mirror the JSON of the backend.
export interface AMAP {
  id: string
  name: string
}
export interface DeliveryDate {
  id: string
  periodId: string
  date: string // YYYY-MM-DD
}
export type PeriodStatus = 'DRAFT' | 'OPEN'
export interface SubscriptionPeriod {
  id: string
  amapId: string
  start: string // YYYY-MM-DD
  end: string
  status: PeriodStatus
  deliveryDates: DeliveryDate[]
}
export interface NotificationResult {
  producerId: string
  channel: 'EMAIL'
  status: 'SENT' | 'FAILED'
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
  if (!res.ok) throw new Error(data?.error?.message ?? `Request failed (${res.status})`)
  return data as T
}

export const api = {
  amaps: () => call<AMAP[]>('GET', '/amaps'),
  createAmap: (name: string) => call<AMAP>('POST', '/amaps', { name }),
  periods: (amapId: string) => call<SubscriptionPeriod[]>('GET', `/amaps/${amapId}/subscription-periods`),
  createPeriod: (amapId: string, start: string, end: string) =>
    call<SubscriptionPeriod>('POST', `/amaps/${amapId}/subscription-periods`, { start, end }),
  addDate: (periodId: string, date: string) =>
    call<DeliveryDate>('POST', `/subscription-periods/${periodId}/delivery-dates`, { date }),
  removeDate: (periodId: string, dateId: string) =>
    call<void>('DELETE', `/subscription-periods/${periodId}/delivery-dates/${dateId}`),
  open: (periodId: string) => call<PeriodOpening>('POST', `/subscription-periods/${periodId}/opening`),
}

// "2027-01-05" → "05/01/2027" (TP1 NFR-14: dates shown as dd/mm/yyyy).
export const showDate = (iso: string) => iso.split('-').reverse().join('/')
