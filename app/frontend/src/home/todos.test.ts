import { describe, expect, it } from 'vitest'
import { type Facts, todosOf } from './todos.ts'

const farm = (more: Partial<Facts['farms'][number]>): Facts['farms'][number] => ({
  producerId: 'bio', name: 'BioGoods', emptyCatalogue: false, invitations: [], missingOffers: [], toRecord: [], toPublish: [], ...more,
})
const keys = (facts: Facts) => todosOf(facts).map((t) => t.key)

describe('home: what each person has to do', () => {
  it('nothing to do gives an empty list', () => {
    expect(todosOf({ farms: [] })).toEqual([])
    expect(todosOf({ farms: [farm({})], manager: { amap: 'AMAP Porto', joiningRequests: 0, farmApplications: 0, hasPeriod: true, draftPeriods: 0 } })).toEqual([])
  })

  it('tells the manager that people are waiting, first', () => {
    const list = todosOf({ farms: [], manager: { amap: 'AMAP Porto', joiningRequests: 1, farmApplications: 0, hasPeriod: false, draftPeriods: 0 } })
    expect(list.map((t) => [t.key, t.path, t.urgent])).toEqual([['joiningRequests', '/members', true], ['createPeriod', '/periods', false]])
  })

  it('tells the manager which farms still have no offer', () => {
    const [todo] = todosOf({ farms: [], manager: { amap: 'AMAP Porto', joiningRequests: 0, farmApplications: 0, hasPeriod: true, draftPeriods: 0, farmsWithoutOffer: ['Serrinha'] } })
    expect([todo.key, todo.path, todo.vars.farms]).toEqual(['missingFarmOffers', '/farms', 'Serrinha'])
  })

  it('asks to open a draft period', () => {
    expect(keys({ farms: [], manager: { amap: 'AMAP Porto', joiningRequests: 0, farmApplications: 0, hasPeriod: true, draftPeriods: 1 } })).toEqual(['openPeriod'])
  })

  it('links the farm straight to the offer of that period', () => {
    const [todo] = todosOf({ farms: [farm({ missingOffers: [{ amapId: 'porto', amap: 'AMAP Porto', periodId: 'p1' }] })] })
    expect(todo.path).toBe('/offer?producer=bio&amap=porto&period=p1')
  })

  it('asks for the catalogue before the offer', () => {
    expect(keys({ farms: [farm({ emptyCatalogue: true, missingOffers: [{ amapId: 'porto', amap: 'AMAP Porto', periodId: 'p1' }] })] })).toEqual(['emptyCatalogue'])
  })

  it('shows an overdue amount instead of the next payment', () => {
    const coProducer = { amap: 'AMAP Porto', toSubscribe: [], overdueCents: 500, nextDue: { date: '2027-01-02', cents: 900 } }
    expect(keys({ farms: [], coProducer })).toEqual(['overdue'])
    expect(keys({ farms: [], coProducer: { ...coProducer, overdueCents: 0 } })).toEqual(['nextDue'])
  })
})
