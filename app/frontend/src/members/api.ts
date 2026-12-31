// REST client for task T7: joining an AMAP (the person) and its members (the AMAP's managers).
import type { Region } from '../visitors/regions.ts'
import { ApiError } from '../shared/apiError.ts'

export type JoiningRequestStatus = 'PENDING' | 'APPROVED' | 'REJECTED'
export interface JoiningRequest {
  id: string
  amap: { id: string; name: string }
  person: { id: string; name: string; email: string; phone: string | null }
  status: JoiningRequestStatus
  termsAcceptedAt: string
  requestedAt: string
  decidedAt: string | null
}
export type FarmingMethod = 'ORGANIC' | 'NOT_ORGANIC'
export interface NewFarm {
  name: string
  region: Region
  mainProducts: string
  farmingMethod: FarmingMethod
}
// FR-08: a farm not on the platform yet asking to supply an AMAP.
export interface FarmApplication {
  id: string
  amap: { id: string; name: string }
  person: { name: string; email: string }
  farmName: string
  region: Region
  mainProducts: string
  farmingMethod: FarmingMethod
  status: JoiningRequestStatus
  requestedAt: string
  decidedAt?: string | null
  rejectionReason?: string | null
}
export interface CoProducer {
  id: string
  personId: string
  amapId: string
  name: string
  email: string
  joinedOn: string // YYYY-MM-DD
  leftOn: string | null
}
// T7 (AC10, AC12): a person named by email; `invited` when an account was created and a link sent to them.
export interface PersonRef {
  id: string
  name: string
  email: string
}
export interface Named {
  person: PersonRef
  invited: boolean
}
export interface AMAP {
  id: string
  name: string
  region?: Region | null // US10
}

// The day of a moment (ISO 8601 with time) in Portugal, as dd/mm/yyyy (NFR-14): 23:30 UTC in summer is the next day.
// T7 review: who may be removed by the person asking (the official manager removes the others).
export type Manager = PersonRef & { official: boolean; canRemove: boolean }

export const lisbonDay = (iso: string) =>
  new Intl.DateTimeFormat('pt-PT', { timeZone: 'Europe/Lisbon', day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date(iso))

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

export const membersApi = {
  amaps: () => call<AMAP[]>('GET', '/amaps'),
  // AC2, AC5: the person's side
  askToJoin: (amapId: string) => call<JoiningRequest>('POST', `/amaps/${amapId}/joining-requests`, { acceptTerms: true }),
  // FR-08: ask to bring a new farm into the AMAP.
  applyWithFarm: (amapId: string, farm: NewFarm) =>
    call<FarmApplication>('POST', `/amaps/${amapId}/farm-applications`, farm),
  myFarmApplications: () => call<FarmApplication[]>('GET', '/me/farm-applications'),
  farmApplications: (amapId: string) => call<FarmApplication[]>('GET', `/amaps/${amapId}/farm-applications`),
  // T7 review: the new farms the AMAP rejected, last first
  rejectedFarmApplications: (amapId: string) => call<FarmApplication[]>('GET', `/amaps/${amapId}/farm-applications?status=REJECTED`),
  decideFarm: (amapId: string, id: string, status: 'APPROVED' | 'REJECTED', reason?: string) =>
    call<FarmApplication>('PATCH', `/amaps/${amapId}/farm-applications/${id}`, { status, reason }),
  myRequests: () => call<JoiningRequest[]>('GET', '/me/joining-requests'),
  // AC3, AC4, AC7: the managers' side
  pendingRequests: (amapId: string) => call<JoiningRequest[]>('GET', `/amaps/${amapId}/joining-requests?status=PENDING`),
  decide: (amapId: string, id: string, status: 'APPROVED' | 'REJECTED') =>
    call<JoiningRequest>('PATCH', `/amaps/${amapId}/joining-requests/${id}`, { status }),
  coProducers: (amapId: string) => call<CoProducer[]>('GET', `/amaps/${amapId}/co-producers`),
  recordLeaving: (amapId: string, id: string, leftOn: string) =>
    call<CoProducer>('PATCH', `/amaps/${amapId}/co-producers/${id}`, { leftOn }),
  // AC10, AC12: the AMAP's managers (FAIR names the first one, a manager names others)
  managers: (amapId: string) => call<Manager[]>('GET', `/amaps/${amapId}/managers`),
  removeManager: (amapId: string, personId: string) => call<void>('DELETE', `/amaps/${amapId}/managers/${personId}`),
  addManager: (amapId: string, person: { name: string; email: string }) =>
    call<Named>('POST', `/amaps/${amapId}/managers`, person),
}
