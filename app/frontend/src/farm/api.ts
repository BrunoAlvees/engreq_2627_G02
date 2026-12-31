// REST client for task T7: a farm's people and roles (AC11, AC12, AC15 to AC17) and the farm's side of its link with
// each AMAP (FR-08: apply, accept or decline an invitation; AC13, AC14).
import type { Named, PersonRef } from '../members/api.ts'
import type { FarmPermission } from '../session/api.ts'
import { ApiError } from '../shared/apiError.ts'
import type { AMAP, SupplyStatus } from '../subscriptionPeriods/api.ts'

export const PERMISSIONS: FarmPermission[] = ['CATALOGUE', 'OFFER', 'DELIVERIES', 'MEMBERS']

export interface FarmPerson {
  id: string // the FarmMember
  person: PersonRef
  roles: { id: string; name: string }[]
  permissions: FarmPermission[]
}
export interface FarmRole {
  id: string
  producerId: string
  name: string
  permissions: FarmPermission[]
  people: number
}
export interface FarmAmap {
  amap: AMAP
  status: SupplyStatus
  active: boolean
  application: string | null
  rejectionReason?: string | null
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

const farm = (producerId: string) => `/producers/${producerId}`
export const farmApi = {
  people: (producerId: string) => call<FarmPerson[]>('GET', `${farm(producerId)}/members`),
  // Without roleIds the person gets the farm's management role "Gestão" (how FAIR names the first person, AC11).
  addPerson: (producerId: string, person: { name: string; email: string; roleIds?: string[] }) =>
    call<FarmPerson & Pick<Named, 'invited'>>('POST', `${farm(producerId)}/members`, person),
  changePerson: (producerId: string, memberId: string, roleIds: string[]) =>
    call<FarmPerson>('PUT', `${farm(producerId)}/members/${memberId}`, { roleIds }),
  removePerson: (producerId: string, memberId: string) => call<void>('DELETE', `${farm(producerId)}/members/${memberId}`),
  roles: (producerId: string) => call<FarmRole[]>('GET', `${farm(producerId)}/farm-roles`),
  createRole: (producerId: string, role: { name: string; permissions: FarmPermission[] }) =>
    call<FarmRole>('POST', `${farm(producerId)}/farm-roles`, role),
  changeRole: (producerId: string, roleId: string, role: { name: string; permissions: FarmPermission[] }) =>
    call<FarmRole>('PUT', `${farm(producerId)}/farm-roles/${roleId}`, role),
  deleteRole: (producerId: string, roleId: string) => call<void>('DELETE', `${farm(producerId)}/farm-roles/${roleId}`),
  // FR-08: the farm's side of each link
  amaps: (producerId: string) => call<FarmAmap[]>('GET', `${farm(producerId)}/amaps`),
  allAmaps: () => call<AMAP[]>('GET', '/amaps'),
  apply: (producerId: string, amapId: string, application: string) =>
    call<unknown>('PUT', `${farm(producerId)}/amaps/${amapId}`, { status: 'APPLIED', application }),
  accept: (producerId: string, amapId: string) => call<unknown>('PUT', `${farm(producerId)}/amaps/${amapId}`, { status: 'ACTIVE' }),
  // decline an invitation or withdraw an application
  removeLink: (producerId: string, amapId: string) => call<void>('DELETE', `${farm(producerId)}/amaps/${amapId}`),
}
