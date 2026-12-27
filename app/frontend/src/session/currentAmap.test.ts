import { describe, expect, it } from 'vitest'
import type { Me } from './api.ts'
import { amapsOf, pickAmap, scopedTo } from './currentAmap.ts'

// Task T7, AC6: a person in more than one AMAP uses one at a time, and each screen sees only that one.
const porto = { id: 'porto', name: 'AMAP Porto' }
const braga = { id: 'braga', name: 'AMAP Braga' }
const me = (managed: typeof porto[], member: typeof porto[]): Me => ({
  person: { id: 'p', name: 'Rita', email: 'rita@example.org' },
  fairAdministrator: false,
  managedAmaps: managed,
  coProducerOf: member,
  farms: [{ producer: { id: 'f', name: 'BioGoods' }, roles: ['Gestão'], permissions: ['CATALOGUE'] }],
})

describe('T7 AC6: the AMAP in use', () => {
  it('lists every AMAP the person belongs to once, by name', () => {
    expect(amapsOf(me([porto], [porto, braga]))).toEqual([braga, porto])
    expect(amapsOf(me([], []))).toEqual([])
  })

  it('opens on the AMAP used last, or the first when that one is no longer the person’s', () => {
    const rita = me([porto], [braga])
    expect(pickAmap(rita, 'porto')).toEqual(porto)
    expect(pickAmap(rita, 'gone')).toEqual(braga)
    expect(pickAmap(rita, null)).toEqual(braga)
    expect(pickAmap(me([], []), 'porto')).toBeUndefined()
  })

  it('each screen sees only the roles in the AMAP in use; farm roles stay', () => {
    const rita = me([porto], [porto, braga])
    const inBraga = scopedTo(rita, braga)
    expect(inBraga.managedAmaps).toEqual([])
    expect(inBraga.coProducerOf).toEqual([braga])
    expect(inBraga.farms).toEqual(rita.farms)
    expect(scopedTo(rita, porto).managedAmaps).toEqual([porto])
    expect(scopedTo(rita, undefined)).toBe(rita)
  })
})
