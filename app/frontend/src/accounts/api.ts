// REST client for the account statements (US5). Types mirror the JSON of the backend.
// AMAPs and periods are read with the US2 client (subscriptionPeriods/api.ts).
import { ApiError } from '../shared/apiError.ts'

export interface Money {
  cents: number // may be negative in a balance (a credit)
  currency: 'EUR'
}
export interface AccountStatement {
  id: string
  holder: { kind: 'CO_PRODUCER' | 'PRODUCER' | 'AMAP'; id: string; name: string } // AMAP: its own account (Sprint 2)
  previousBalance: Money
  periodAmount: Money
  payments: Money
  balance: Money
}
export interface PeriodStatements {
  periodId: string
  calculatedAt: string | null // ISO date-time; null before the first calculation
  coProducers: AccountStatement[]
  producers: AccountStatement[]
  // Sprint 2 (account aggregation): the AMAP's account (null before the first calculation) and the payment counts.
  amap: AccountStatement | null
  paymentCounts: { withAggregation: number; withoutAggregation: number }
}

// A payment through the AMAP: holder CO_PRODUCER = paid to the AMAP; PRODUCER = paid by the AMAP to the farm.
export type AMAPPaymentMethod = 'CASH' | 'MB_WAY' | 'BANK_TRANSFER'
export interface AMAPPayment {
  id: string
  periodId: string
  holder: { kind: 'CO_PRODUCER' | 'PRODUCER'; id: string; name: string }
  amount: Money
  method: AMAPPaymentMethod
  paidAt: string // ISO date-time
}

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`/api${path}`, body === undefined ? { method } : { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  const data = await res.json().catch(() => ({}))
  // 502-504: the server is restarting (deploy) or not answering, as in the other screens.
  const fallback = res.status >= 502 && res.status <= 504 ? 'UNAVAILABLE' : 'UNKNOWN'
  if (!res.ok) throw new ApiError(data?.error?.code ?? fallback, data?.error?.message ?? `Request failed (${res.status})`)
  return data as T
}

export const accountsApi = {
  statements: (periodId: string) => call<PeriodStatements>('GET', `/subscription-periods/${encodeURIComponent(periodId)}/account-statements`),
  calculate: (periodId: string) => call<PeriodStatements>('POST', `/subscription-periods/${encodeURIComponent(periodId)}/account-statements`),
  amapPayments: (periodId: string) => call<AMAPPayment[]>('GET', `/subscription-periods/${encodeURIComponent(periodId)}/amap-payments`),
  recordAmapPayment: (
    periodId: string,
    body: { holder: { kind: 'CO_PRODUCER' | 'PRODUCER'; id: string }; amount: { cents: number; currency: 'EUR' }; method: AMAPPaymentMethod; paidOn: string },
  ) => call<AMAPPayment>('POST', `/subscription-periods/${encodeURIComponent(periodId)}/amap-payments`, body),
}
