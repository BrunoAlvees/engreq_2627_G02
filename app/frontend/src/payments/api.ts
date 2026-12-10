// REST client for the AMAP management's payments screen (US4 payments, Bruno 10/12). Types mirror the backend JSON.
import { ApiError } from '../shared/apiError.ts'
import type { Money, PaymentSummary, Subscription } from '../subscriptions/api.ts'

export type RecordMethod = 'CASH' | 'MB_WAY' | 'BANK_TRANSFER'
export interface PaymentRecord {
  id: string
  amount: Money
  method: 'STRIPE' | RecordMethod
  status: 'PAID' | 'PENDING'
  paidAt: string
}
export type SubscriptionPayments = Omit<Subscription, 'payment'> & {
  coProducer: { id: string; name: string }
  producer: { id: string; name: string }
  payment: PaymentSummary
  payments: PaymentRecord[]
}

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`/api${path}`, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  })
  const data = await res.json().catch(() => ({}))
  const fallback = res.status >= 502 && res.status <= 504 ? 'UNAVAILABLE' : 'UNKNOWN'
  if (!res.ok) throw new ApiError(data?.error?.code ?? fallback, data?.error?.message ?? `Request failed (${res.status})`)
  return data as T
}

const enc = encodeURIComponent
export const paymentsApi = {
  list: (periodId: string) => call<SubscriptionPayments[]>('GET', `/subscription-periods/${enc(periodId)}/subscriptions`),
  record: (periodId: string, subscriptionId: string, body: { amount: { cents: number }; method: RecordMethod; paidOn: string }) =>
    call<PaymentRecord>('POST', `/subscription-periods/${enc(periodId)}/subscriptions/${enc(subscriptionId)}/payments`, body),
}
