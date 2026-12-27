// REST client for task T8: a person's own notifications (AC4) and those of an AMAP, for its managers (AC6).
import { ApiError } from '../shared/apiError.ts'

export const NOTIFICATION_EVENTS = [
  'PERIOD_OPENED', 'OFFER_CREATED', 'SUBSCRIPTION_CREATED', 'SUBSCRIPTION_CHANGED', 'SUBSCRIPTION_CANCELLED', 'PAYMENT_RECORDED',
  'AMOUNTS_CALCULATED', 'COMPOSITION_PUBLISHED', 'DELIVERY_CHANGED', 'JOINING_REQUESTED', 'JOINING_DECIDED', 'PASSWORD_LINK',
  'ACCOUNT_INVITATION', 'OTHER',
] as const
export type NotificationEvent = (typeof NOTIFICATION_EVENTS)[number]

export interface Notification {
  id: string
  event: NotificationEvent
  amapId: string | null
  recipient: string // the email address it was sent to
  subject: string
  text: string // in Portuguese (AC1)
  createdAt: string // ISO 8601
  status: 'SENT' | 'FAILED'
  failure: 'NO_EMAIL_ADDRESS' | 'SEND_ERROR' | null
}

async function get<T>(path: string): Promise<T> {
  const res = await fetch(`/api${path}`)
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new ApiError(data?.error?.code ?? 'UNKNOWN', data?.error?.message ?? `Request failed (${res.status})`)
  return data as T
}

export const notificationsApi = {
  mine: () => get<Notification[]>('/me/notifications'),
  ofAmap: (amapId: string) => get<Notification[]>(`/amaps/${amapId}/notifications`),
}
