// The home screen: what each person has to do now, per role, each with the screen where it is done.
// Pure, so it is tested (todos.test.ts); load.ts gathers the facts from the existing API.

export interface Facts {
  manager?: {
    amap: string
    joiningRequests: number
    farmApplications: number
    hasPeriod: boolean // an open or draft period that has not ended
    draftPeriods: number
    farmsWithoutOffer?: string[] // active farms with no offer in an open period
    noActiveFarm?: boolean
  }
  farms: {
    producerId: string
    name: string
    emptyCatalogue: boolean
    invitations: string[] // AMAP names that invited the farm
    waiting?: string[] // AMAP names that have not answered the farm's application
    missingOffers: { amapId: string; amap: string; periodId: string }[]
    toRecord: { amap: string; date: string }[] // delivery dates arrived and not recorded
    toPublish: { amap: string; date: string }[] // next delivery with a basket composition not sent yet
  }[]
  coProducer?: {
    amap: string
    toSubscribe: string[] // farms with an offer still open and no subscription
    overdueCents: number
    nextDue: { date: string; cents: number } | null
  }
}

export type Area = 'manager' | 'producer' | 'coproducer'
export type TodoKey =
  | 'joiningRequests' | 'farmApplications' | 'createPeriod' | 'openPeriod' | 'noFarms' | 'missingFarmOffers'
  | 'emptyCatalogue' | 'invitation' | 'waitingApproval' | 'missingOffer' | 'toRecord' | 'toPublish'
  | 'toSubscribe' | 'overdue' | 'nextDue'
export interface Todo {
  area: Area
  key: TodoKey
  path: string // the screen where it is done
  vars: Record<string, string | number>
  urgent: boolean // someone is waiting or a date has passed
}

export function todosOf(facts: Facts): Todo[] {
  const list: Todo[] = []
  const add = (area: Area, key: TodoKey, path: string, vars: Todo['vars'] = {}, urgent = false) =>
    list.push({ area, key, path, vars, urgent })

  const m = facts.manager
  if (m) {
    if (m.joiningRequests > 0) add('manager', 'joiningRequests', '/members', { n: m.joiningRequests }, true)
    if (m.farmApplications > 0) add('manager', 'farmApplications', '/farms', { n: m.farmApplications }, true)
    if (!m.hasPeriod) add('manager', 'createPeriod', '/periods', { amap: m.amap })
    else if (m.draftPeriods > 0) add('manager', 'openPeriod', '/periods', { amap: m.amap })
    // what still keeps co-producers from subscribing
    if (m.noActiveFarm) add('manager', 'noFarms', '/farms', { amap: m.amap })
    if (m.farmsWithoutOffer?.length) add('manager', 'missingFarmOffers', '/farms', { farms: m.farmsWithoutOffer.join(', ') })
  }

  for (const f of facts.farms) {
    for (const amap of f.invitations) add('producer', 'invitation', '/farm-amaps', { farm: f.name, amap }, true)
    for (const amap of f.waiting ?? []) add('producer', 'waitingApproval', '/farm-amaps', { farm: f.name, amap })
    for (const d of f.toRecord) add('producer', 'toRecord', '/deliveries', { farm: f.name, ...d }, true)
    if (f.emptyCatalogue) add('producer', 'emptyCatalogue', '/catalogue', { farm: f.name })
    // without a catalogue there is nothing to offer yet: the catalogue comes first
    else
      for (const o of f.missingOffers) {
        const query = new URLSearchParams({ producer: f.producerId, amap: o.amapId, period: o.periodId })
        add('producer', 'missingOffer', `/offer?${query}`, { farm: f.name, amap: o.amap })
      }
    for (const d of f.toPublish) add('producer', 'toPublish', '/compositions', { farm: f.name, ...d })
  }

  const c = facts.coProducer
  if (c) {
    if (c.overdueCents > 0) add('coproducer', 'overdue', '/coproducer/mine', { cents: c.overdueCents }, true)
    if (c.toSubscribe.length > 0) add('coproducer', 'toSubscribe', '/coproducer', { farms: c.toSubscribe.join(', ') })
    if (c.nextDue && c.overdueCents === 0) add('coproducer', 'nextDue', '/coproducer/mine', { date: c.nextDue.date, cents: c.nextDue.cents })
  }

  return list.sort((a, b) => Number(b.urgent) - Number(a.urgent))
}
