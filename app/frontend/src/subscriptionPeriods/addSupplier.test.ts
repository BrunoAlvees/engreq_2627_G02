import { describe, expect, it } from 'vitest'
import { addSupplier, type SupplierApi } from './addSupplier.ts'

// A fake API that records the calls and, like the backend, refuses the manager's email change for a farm that
// does not supply the AMAP yet (403 in access/policy.ts).
function fakeApi() {
  const calls: string[] = []
  const linked = new Set<string>()
  const api: SupplierApi = {
    setSupplier: async (_amapId, producerId, status) => {
      calls.push(`link ${producerId} ${status}`)
      linked.add(producerId)
    },
    setProducerEmail: async (producerId, email) => {
      if (!linked.has(producerId)) throw new Error('403: the farm does not supply this AMAP')
      calls.push(`email ${producerId} ${email}`)
    },
  }
  return { api, calls }
}

describe('addSupplier (US2, Sprint 1 Review finding F1)', () => {
  it('invites the farm (T7) before saving the contact email typed with it', async () => {
    const { api, calls } = fakeApi()
    await addSupplier(api, 'amap-porto', 'biogoods', 'biogoods@example.test')
    expect(calls).toEqual(['link biogoods INVITED', 'email biogoods biogoods@example.test'])
  })

  it('only links the farm when no email is typed', async () => {
    const { api, calls } = fakeApi()
    await addSupplier(api, 'amap-porto', 'serrinha', null)
    expect(calls).toEqual(['link serrinha INVITED'])
  })
})
