// REST client for sign-in (task T6). The session is an httpOnly cookie set by the API: the page never sees the token.
import { ApiError } from '../shared/apiError.ts'

export type FarmPermission = 'CATALOGUE' | 'OFFER' | 'DELIVERIES' | 'MEMBERS'
export interface Me {
  person: { id: string; name: string; email: string }
  fairAdministrator: boolean
  managedAmaps: { id: string; name: string }[]
  coProducerOf: { id: string; name: string }[]
  formerCoProducerOf?: { id: string; name: string }[] // left: still sees and pays what they subscribed
  farms: { producer: { id: string; name: string }; roles: string[]; permissions: FarmPermission[] }[]
}

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`/api${path}`, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new ApiError(data?.error?.code ?? 'UNKNOWN', data?.error?.message ?? `Request failed (${res.status})`)
  return data as T
}

export const sessionApi = {
  me: () => call<Me>('GET', '/me'),
  signIn: (email: string, password: string) => call<Me>('POST', '/sessions', { email, password }),
  signOut: () => call<void>('DELETE', '/sessions/current'),
  // Task T7: a visitor creates their own account (AC1) and is signed in; a forgotten password (AC9).
  createAccount: (input: { name: string; email: string; password: string; phone?: string }) => call<Me>('POST', '/people', input),
  askPasswordLink: (email: string) => call<void>('POST', '/password-reset-requests', { email }),
  resetPassword: (token: string, password: string) => call<void>('POST', '/password-resets', { token, password }),
}

// The farms where this person may do something (US1: CATALOGUE, US3: OFFER).
export const farmsWith = (me: Me, permission: FarmPermission) =>
  me.farms.filter((f) => f.permissions.includes(permission)).map((f) => f.producer)
