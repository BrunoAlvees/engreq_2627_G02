import { useEffect, useState } from 'react'
import { useLanguage, useT } from '../i18n/language.ts'
import LanguageSwitch from '../i18n/LanguageSwitch.tsx'
import { type AMAP, api, periodName, type SubscriptionPeriod, weekday } from '../subscriptionPeriods/api.ts'
import { useSession } from '../session/SessionContext.ts'
import { ApiError } from '../shared/apiError.ts'
import { AppShell, Button, Card, Notice, PageHeader, SelectField, Table, formatDate, formatMoney } from '../ui'
import { kpisApi, type PeriodKpis } from './api.ts'
import { type Key, messages } from './messages.ts'
import './kpis.css'

// US7: the AMAP Manager reads the management KPIs of a subscription period (brief examples, decided 08/12):
// K1 value delivered per producer, per delivery and per period; K2 average value subscribed per co-producer, per
// delivery and per period (docs/tp2/Sprint1PlanEN.md, 2.1). Built with the base components in src/ui.
// Deliveries are the rows (a period has many, an AMAP few producers), so the tables stay narrow.
// T6: only the AMAPs the signed-in person manages; a manager of one AMAP goes straight to its latest open period.
export default function Kpis() {
  const { lang } = useLanguage()
  const t = useT(messages)
  const me = useSession()
  const params = new URLSearchParams(location.search)
  const [allAmaps, setAmaps] = useState<AMAP[]>([])
  const amaps = allAmaps.filter((a) => me.managedAmaps.some((m) => m.id === a.id))
  const [amapId, setAmapId] = useState(() => params.get('amap') ?? (me.managedAmaps.length === 1 ? me.managedAmaps[0].id : ''))
  const [periods, setPeriods] = useState<SubscriptionPeriod[]>([])
  const [periodId, setPeriodId] = useState(() => params.get('period') ?? '')
  const [loaded, setLoaded] = useState<PeriodKpis>()
  const [error, setError] = useState<unknown>()

  // Only open periods: a draft has no subscriptions. The latest one is chosen when none is.
  useEffect(() => {
    let current = true
    Promise.all([api.amaps(), amapId ? api.periods(amapId) : Promise.resolve([])])
      .then(([a, p]) => {
        if (!current) return
        setAmaps(a)
        const open = p.filter((x) => x.status === 'OPEN')
        setPeriods(open)
        if (open.length > 0) setPeriodId((chosen) => (open.some((x) => x.id === chosen) ? chosen : open[open.length - 1].id))
      })
      .catch(setError)
    return () => {
      current = false
    }
  }, [amapId])

  // A slow answer for a period chosen before is ignored, so the tables always belong to the chosen period.
  useEffect(() => {
    let current = true
    if (periodId)
      kpisApi
        .forPeriod(periodId)
        .then((k) => current && setLoaded(k))
        .catch((e) => current && setError(e))
    return () => {
      current = false
    }
  }, [periodId])

  const errorText = (e: unknown) => {
    const key = `err_${e instanceof ApiError ? e.code : 'UNKNOWN'}`
    return key in messages[lang] ? t(key as Key) : t('err_UNKNOWN')
  }

  const amapName = amaps.find((a) => a.id === amapId)?.name ?? ''
  const period = periods.find((p) => p.id === periodId)
  const data = loaded?.periodId === periodId ? loaded : undefined
  const money = (cents: number) => formatMoney(cents)
  const dateLabel = (iso: string) => `${weekday(iso, lang)} ${formatDate(iso)}`

  const k1 = data?.deliveredByProducer ?? []
  const deliveredTotal = k1.reduce((sum, p) => sum + p.period.cents, 0)
  const empty = !!data && k1.length === 0 && data.averageOverPeriod.coProducers === 0

  return (
    <AppShell role="manager" active="kpis" user={{ name: t('manager'), detail: amapName || '—' }}>
      <PageHeader eyebrow={`${t('kicker')}${amapName ? ` · ${amapName}` : ''}`} title={t('title')} actions={<LanguageSwitch />} />

      {error !== undefined && (
        <div className="kpis-toast">
          <Notice tone="error">
            <span>{errorText(error)}</span>
            <Button variant="link" aria-label={t('closeMessage')} onClick={() => setError(undefined)}>
              ×
            </Button>
          </Notice>
        </div>
      )}

      <div className="kpis-stack">
        <Card>
          <div className="kpis-pick">
            {amaps.length > 1 && (
              <SelectField label={t('amap')} value={amapId} onChange={(e) => { setAmapId(e.target.value); setPeriodId('') }}>
                <option value="">{t('chooseAmap')}</option>
                {amaps.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </SelectField>
            )}
            <SelectField label={t('period')} value={periodId} disabled={!amapId || periods.length === 0} onChange={(e) => setPeriodId(e.target.value)}>
              <option value="">{t('choosePeriod')}</option>
              {periods.map((p) => (
                <option key={p.id} value={p.id}>
                  {periodName(p.start, p.end, lang)}
                </option>
              ))}
            </SelectField>
          </div>
          {amapId && periods.length === 0 && <p className="kpis-hint">{t('noOpenPeriods')}</p>}
        </Card>

        {period && data && (
          <>
            {empty && <Notice>{t('noSubscriptions')}</Notice>}

            <div className="kpis-tiles">
              <Card>
                <div className="kpis-tile">
                  <span>{t('tileDelivered')}</span>
                  <strong>{money(deliveredTotal)}</strong>
                  <small>{t('tileDeliveredHint')}</small>
                </div>
              </Card>
              <Card>
                <div className="kpis-tile">
                  <span>{t('tileAverage')}</span>
                  <strong>{data.averageOverPeriod.average ? money(data.averageOverPeriod.average.cents) : '—'}</strong>
                  <small>{t('tileAverageHint', { n: data.averageOverPeriod.coProducers })}</small>
                </div>
              </Card>
            </div>

            <Card title={t('k1Title')}>
              <p className="kpis-hint">{t('k1Hint')}</p>
              {k1.length === 0 ? (
                <p className="kpis-hint">{t('noProducers')}</p>
              ) : (
                <Table numeric={k1.map((_, i) => i + 1).concat(k1.length + 1)} columns={[t('colDelivery'), ...k1.map((p) => p.producer.name), t('colTotal')]}>
                  {data.deliveryDates.map((d, i) => (
                    <tr key={d.id}>
                      <td>{dateLabel(d.date)}</td>
                      {k1.map((p) => {
                        const cell = p.byDelivery[i]
                        return (
                          <td key={p.producer.id} className="kpis-num">
                            {cell.recorded ? money(cell.delivered.cents) : <span className="kpis-pending">{t('notRecorded')}</span>}
                          </td>
                        )
                      })}
                      <td className="kpis-num">{money(k1.reduce((sum, p) => sum + p.byDelivery[i].delivered.cents, 0))}</td>
                    </tr>
                  ))}
                  <tr className="kpis-total">
                    <td>{t('wholePeriod')}</td>
                    {k1.map((p) => (
                      <td key={p.producer.id} className="kpis-num">
                        {money(p.period.cents)}
                      </td>
                    ))}
                    <td className="kpis-num">{money(deliveredTotal)}</td>
                  </tr>
                </Table>
              )}
            </Card>

            <Card title={t('k2Title')}>
              <p className="kpis-hint">{t('k2Hint')}</p>
              <Table numeric={[1, 2, 3]} columns={[t('colDelivery'), t('colSubscribed'), t('colCoProducers'), t('colAverage')]}>
                {data.averageByDelivery.map((a) => (
                  <tr key={a.deliveryDate.id}>
                    <td>{dateLabel(a.deliveryDate.date)}</td>
                    <td className="kpis-num">{money(a.subscribed.cents)}</td>
                    <td className="kpis-num">{a.coProducers}</td>
                    <td className="kpis-num">{a.average ? money(a.average.cents) : '—'}</td>
                  </tr>
                ))}
                <tr className="kpis-total">
                  <td>{t('wholePeriod')}</td>
                  <td className="kpis-num">{money(data.averageOverPeriod.subscribed.cents)}</td>
                  <td className="kpis-num">{data.averageOverPeriod.coProducers}</td>
                  <td className="kpis-num">{data.averageOverPeriod.average ? money(data.averageOverPeriod.average.cents) : '—'}</td>
                </tr>
              </Table>
            </Card>
          </>
        )}
      </div>
    </AppShell>
  )
}
