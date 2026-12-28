// The facts behind the home screen, read with the clients the other screens already use. A request that fails leaves
// its part empty and is reported, so one failure never hides the rest.
import { compositionsApi } from '../basketCompositions/api.ts'
import { api as catalogueApi } from '../catalogue/api.ts'
import { deliveriesApi } from '../deliveries/api.ts'
import { membersApi } from '../members/api.ts'
import { api as offersApi } from '../periodOffers/api.ts'
import { farmsWith, type Me } from '../session/api.ts'
import { api as periodsApi, type SubscriptionPeriod } from '../subscriptionPeriods/api.ts'
import { subscriptionsApi } from '../subscriptions/api.ts'
import type { Facts } from './todos.ts'

export const todayInPortugal = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Lisbon' }).format(new Date())

export async function loadFacts(me: Me, today = todayInPortugal()): Promise<{ facts: Facts; failed: boolean }> {
  let failed = false
  const safe = <T,>(request: Promise<T>, fallback: T) =>
    request.catch(() => {
      failed = true
      return fallback
    })
  const current = (periods: SubscriptionPeriod[]) => periods.filter((p) => p.end >= today)
  const facts: Facts = { farms: [] }

  const managed = me.managedAmaps[0] // the AMAP in use (session/currentAmap.ts)
  if (managed) {
    const [requests, newFarms, suppliers, periods] = await Promise.all([
      safe(membersApi.pendingRequests(managed.id), []),
      safe(membersApi.farmApplications(managed.id), []),
      safe(periodsApi.suppliers(managed.id), []),
      safe(periodsApi.periods(managed.id), undefined),
    ])
    facts.manager = {
      amap: managed.name,
      joiningRequests: requests.length,
      farmApplications: newFarms.length + suppliers.filter((s) => s.status === 'APPLIED').length,
      hasPeriod: !periods || current(periods).length > 0,
      draftPeriods: current(periods ?? []).filter((p) => p.status === 'DRAFT').length,
      noActiveFarm: suppliers.length > 0 && !suppliers.some((s) => s.active),
      farmsWithoutOffer: [],
    }
    for (const period of current(periods ?? []).filter((p) => p.status === 'OPEN')) {
      for (const { producer, active } of suppliers) {
        if (!active) continue
        const offers = await safe(offersApi.list(producer.id, period.id), undefined)
        if (offers?.length === 0) facts.manager.farmsWithoutOffer!.push(producer.name)
      }
    }
  }

  const has = (permission: Parameters<typeof farmsWith>[1], id: string) => farmsWith(me, permission).some((p) => p.id === id)
  for (const { producer } of me.farms) {
    const farm: Facts['farms'][number] = {
      producerId: producer.id, name: producer.name, emptyCatalogue: false, invitations: [], missingOffers: [], toRecord: [], toPublish: [],
    }
    facts.farms.push(farm)
    if (has('CATALOGUE', producer.id)) {
      const catalogue = await safe(catalogueApi.catalogue(producer.id), undefined)
      farm.emptyCatalogue = !!catalogue && catalogue.simple.length + catalogue.composite.length === 0
    }
    const supplies = await safe(periodsApi.amapsOf(producer.id), [])
    farm.waiting = supplies.filter((s) => s.status === 'APPLIED').map((s) => s.amap.name)
    if (has('MEMBERS', producer.id)) farm.invitations = supplies.filter((s) => s.status === 'INVITED').map((s) => s.amap.name)
    for (const { amap, active } of supplies) {
      const open = current(await safe(periodsApi.periods(amap.id), [])).filter((p) => p.status === 'OPEN')
      for (const period of open) {
        const offers = has('OFFER', producer.id) ? await safe(offersApi.list(producer.id, period.id), undefined) : undefined
        if (offers?.length === 0 && active) farm.missingOffers.push({ amapId: amap.id, amap: amap.name, periodId: period.id })
        if (!has('DELIVERIES', producer.id)) continue
        const list = await safe(deliveriesApi.list(producer.id, period.id), undefined)
        const deliveries = list?.deliveries ?? []
        for (const d of deliveries) if (d.recordable && !d.recorded) farm.toRecord.push({ amap: amap.name, date: d.deliveryDate.date })
        // the next delivery with subscribers: were they told what is in their baskets?
        const next = deliveries.find((d) => !d.recorded && d.deliveryDate.date >= today)
        const offer = offers?.[0]
        if (next && offer?.lines.some((l) => l.offerKind === 'composite')) {
          const { compositions } = await safe(compositionsApi.list(producer.id, offer.id), { compositions: [] })
          if (compositions.some((c) => c.deliveryDate.id === next.deliveryDate.id && !c.delivered && (!c.publishedAt || c.changedSincePublication))) {
            farm.toPublish.push({ amap: amap.name, date: next.deliveryDate.date })
          }
        }
      }
    }
  }

  const joined = me.coProducerOf[0]
  if (joined) {
    const coProducer: NonNullable<Facts['coProducer']> = { amap: joined.name, toSubscribe: [], overdueCents: 0, nextDue: null }
    facts.coProducer = coProducer
    const open = current(await safe(periodsApi.periods(joined.id), [])).filter((p) => p.status === 'OPEN')
    for (const period of open) {
      const [offers, mine] = await Promise.all([
        safe(subscriptionsApi.offers(period.id), undefined),
        safe(subscriptionsApi.mine(period.id), undefined),
      ])
      if (!offers || !mine) continue
      const closed = !!offers.subscriptionDeadline && offers.subscriptionDeadline < today
      if (!closed) {
        const subscribed = new Set(mine.map((s) => s.producerId))
        for (const o of offers.offers) if (!subscribed.has(o.producer.id)) coProducer.toSubscribe.push(o.producer.name)
      }
      for (const s of mine) {
        if (!s.payment) continue
        coProducer.overdueCents += s.payment.overdue.cents
        const date = s.payment.nextDueDate
        if (date && s.payment.remaining.cents > 0 && (!coProducer.nextDue || date < coProducer.nextDue.date)) {
          coProducer.nextDue = { date, cents: s.payment.dueNow.cents || s.payment.remaining.cents }
        }
      }
    }
  }

  return { facts, failed }
}
