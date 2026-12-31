import { useEffect, useState } from 'react'
import { locale, useLanguage, useT } from '../i18n/language.ts'
import { membersApi } from '../members/api.ts'
import type { Me } from '../session/api.ts'
import { api as periodsApi, type SubscriptionPeriod } from '../subscriptionPeriods/api.ts'
import { type PeriodOffers, subscriptionsApi } from '../subscriptions/api.ts'
import { Button, formatDate, formatMoney } from '../ui'
import { todayInPortugal } from './load.ts'
import { messages } from './messages.ts'
import { upcomingDates } from './summary.ts'

const currentOpen = async (amapId: string, today: string) =>
  (await periodsApi.periods(amapId)).filter((p) => p.status === 'OPEN' && p.end >= today)

// The AMAP in figures and the calendar of its open period (AMAP Manager).
export function ManagerOverview({ me }: { me: Me }) {
  const t = useT(messages)
  const amap = me.managedAmaps[0]
  const [data, setData] = useState<{ coProducers: number; farms: string[]; periods: SubscriptionPeriod[] }>()
  useEffect(() => {
    if (!amap) return
    let current = true
    Promise.all([membersApi.coProducers(amap.id), periodsApi.suppliers(amap.id), currentOpen(amap.id, todayInPortugal())]).then(
      ([people, suppliers, periods]) => {
        if (current) setData({ coProducers: people.filter((c) => !c.leftOn).length, farms: suppliers.filter((s) => s.active).map((s) => s.producer.name), periods })
      },
      () => {}, // the list of things to do above already says when something could not be read
    )
    return () => {
      current = false
    }
  }, [amap?.id])
  if (!amap || !data) return null
  const next = upcomingDates(data.periods, todayInPortugal(), 6)
  return (
    <section className="home-overview">
      <h2>{amap.name}</h2>
      <dl className="home-figures">
        <div><dt>{t('coProducers')}</dt><dd>{data.coProducers}</dd></div>
        <div><dt>{t('activeFarms')}</dt><dd>{data.farms.length}</dd><small>{data.farms.join(', ')}</small></div>
        <div><dt>{t('nextDelivery')}</dt><dd>{next[0] ? formatDate(next[0]) : '—'}</dd></div>
      </dl>
      {next.length > 0 && <p className="home-dates"><strong>{t('calendar')}</strong> {next.map(formatDate).join(' · ')}</p>}
    </section>
  )
}

// What can be subscribed now: each farm's products and prices, the deadline and the next deliveries (co-producer).
export function OpenOffers({ me }: { me: Me }) {
  const t = useT(messages)
  const { lang } = useLanguage()
  const amap = me.coProducerOf[0]
  const [data, setData] = useState<{ period: SubscriptionPeriod; offers: PeriodOffers; subscribed: string[] }[]>()
  useEffect(() => {
    if (!amap) return
    let current = true
    currentOpen(amap.id, todayInPortugal())
      .then((periods) =>
        Promise.all(periods.map(async (period) => {
          const [offers, mine] = await Promise.all([subscriptionsApi.offers(period.id), subscriptionsApi.mine(period.id)])
          return { period, offers, subscribed: mine.map((s) => s.producerId) }
        })),
      )
      .then((list) => current && setData(list), () => {})
    return () => {
      current = false
    }
  }, [amap?.id])
  if (!data?.length) return null
  return (
    <>
      {data.map(({ period, offers, subscribed }) => {
        const next = upcomingDates([period], todayInPortugal())
        return (
          <section key={period.id} className="home-overview">
            <h2>{t('offersTitle', { start: formatDate(period.start), end: formatDate(period.end) })}</h2>
            <p className="home-dates">
              {offers.subscriptionDeadline && <span>{t('deadline', { date: formatDate(offers.subscriptionDeadline) })} </span>}
              {next.length > 0 && <span><strong>{t('calendar')}</strong> {next.map(formatDate).join(' · ')}</span>}
            </p>
            {/* one block per farm, so each product is plainly under the farm that offers it */}
            {offers.offers.map((o) => (
              <article key={o.periodOfferId} className="home-farm">
                <header>
                  <h3>{o.producer.name}</h3>
                  {subscribed.includes(o.producer.id)
                    ? <Button variant="link" onClick={() => window.location.assign('/coproducer/mine')}>{t('seeMine')}</Button>
                    : <Button variant="secondary" onClick={() => window.location.assign('/coproducer')}>{t('subscribe')}</Button>}
                </header>
                <ul>
                  {o.items.map((item) => (
                    <li key={item.offerId}>
                      <span>
                        {item.name}
                        {item.packaging && <small> {item.packaging.amount.toLocaleString(locale(lang))} {item.packaging.unit === 'L' ? 'L' : item.packaging.unit.toLowerCase()}</small>}
                      </span>
                      <span>{formatMoney(item.referencePrice.cents)}</span>
                    </li>
                  ))}
                </ul>
              </article>
            ))}
          </section>
        )
      })}
    </>
  )
}
