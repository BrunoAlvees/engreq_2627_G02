import { useEffect, useState } from 'react'
import { useLanguage, useT } from '../i18n/language.ts'
import LanguageSwitch from '../i18n/LanguageSwitch.tsx'
import { useSession } from '../session/SessionContext.ts'
import { ApiError } from '../shared/apiError.ts'
import { api, periodName, type SubscriptionPeriod } from '../subscriptionPeriods/api.ts'
import { AppShell, Badge, Button, Card, Notice, PageHeader, SelectField, Table, formatDate, formatMoney } from '../ui'
import { type PaymentOption, type PeriodOffers, type Subscription, subscriptionsApi } from './api.ts'
import { OrderForm } from './OrderForm.tsx'
import { type Key, messages } from './messages.ts'
import './subscriptions.css'

// US4: the co-producer subscribes to the producers' offers of an open period of their AMAP (OrderForm.tsx: one
// form with every farm, mockup D10 / M06): quantities per delivery and when to pay, from the options each farm gives
// (US3). /coproducer is the form; /coproducer/mine lists the subscriptions with their value and the payments.
// Change or cancel until the subscription's first delivery; after that, the AMAP management (Sprint 2).

// Today in Portugal (yyyy-mm-dd), as the backend checks it.
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Lisbon' }).format(new Date())
const key = (offerId: string, dateId: string) => `${offerId}|${dateId}`

export default function Subscriptions() {
  const { lang } = useLanguage()
  const t = useT(messages)
  const me = useSession()
  const view = location.pathname.startsWith('/coproducer/mine') ? 'mine' : 'subscribe'
  const [periods, setPeriods] = useState<(SubscriptionPeriod & { amapName: string })[]>([])
  const [periodId, setPeriodId] = useState('')
  const [offers, setOffers] = useState<PeriodOffers>()
  const [mine, setMine] = useState<Subscription[]>([])
  const [loading, setLoading] = useState(true)
  const [toast, setToast] = useState<'saved' | 'cancelled' | { paid: number }>()
  const [paying, setPaying] = useState('')
  const [refresh, setRefresh] = useState(0) // reloads after a payment is recorded
  const [error, setError] = useState<unknown>()

  // The open periods of every AMAP the person is a co-producer of; the latest is chosen.
  useEffect(() => {
    Promise.all(me.coProducerOf.map((a) => api.periods(a.id).then((ps) => ps.map((p) => ({ ...p, amapName: a.name })))))
      .then((lists) => {
        const openOnes = lists.flat().filter((p) => p.status === 'OPEN')
        setPeriods(openOnes)
        if (openOnes.length > 0) setPeriodId(openOnes[openOnes.length - 1].id)
        else setLoading(false)
      })
      .catch((e) => { setError(e); setLoading(false) })
  }, [me])

  const reload = (id: string) =>
    Promise.all([subscriptionsApi.offers(id), subscriptionsApi.mine(id)]).then(([o, m]) => { setOffers(o); setMine(m) })

  // Back from Stripe (?subscription=…&checkout=…): the server checks with Stripe and records the payment.
  useEffect(() => {
    const params = new URLSearchParams(location.search)
    const id = params.get('subscription')
    const session = params.get('checkout')
    if (!id || !session) return
    window.history.replaceState(null, '', location.pathname)
    subscriptionsApi.confirmPayment(id, session)
      .then((p) => { setToast({ paid: p.amount.cents }); setRefresh((n) => n + 1) })
      .catch(setError)
  }, [])

  const pay = async (s: Subscription) => {
    try {
      setPaying(s.id)
      setError(undefined)
      window.location.assign((await subscriptionsApi.checkout(s.id)).checkoutUrl)
    } catch (e) {
      setError(e)
      setPaying('')
    }
  }

  useEffect(() => {
    if (!periodId) return
    let current = true
    setLoading(true)
    Promise.all([subscriptionsApi.offers(periodId), subscriptionsApi.mine(periodId)])
      .then(([o, m]) => { if (current) { setOffers(o); setMine(m) } })
      .catch((e) => { if (current) setError(e) })
      .finally(() => { if (current) setLoading(false) })
    return () => { current = false }
  }, [periodId, refresh])

  const errorText = (e: unknown) => {
    const k = `err_${e instanceof ApiError ? e.code : 'UNKNOWN'}`
    return k in messages[lang] ? t(k as Key) : t('err_UNKNOWN')
  }
  const dateOf = (id: string) => offers?.deliveryDates.find((d) => d.id === id)?.date ?? ''
  const locked = (s: Subscription) => s.lines.length > 0 && s.lines.map((l) => dateOf(l.deliveryDateId)).sort()[0] <= today()
  const optionLabel = (o: PaymentOption) =>
    o.schedule === 'UPFRONT' ? t('payUpfront') : o.schedule === 'MONTHLY' ? t('payMonthly', { n: o.instalments }) : t('payPerDelivery')

  const period = periods.find((p) => p.id === periodId)
  const amaps = me.coProducerOf.map((a) => a.name).join(', ')
  const total = mine.reduce((sum, s) => sum + s.total.cents, 0)

  return (
    <AppShell role="coproducer" active={view === 'mine' ? 'my-subscriptions' : 'subscribe'} user={{ name: me.person.name, detail: amaps }}>
      <PageHeader eyebrow={t('kicker')} title={view === 'mine' ? t('titleMine') : t('titleSubscribe')} actions={<LanguageSwitch />} />
      <div className="sub-stack">
        {error !== undefined && <Notice tone="error">{errorText(error)}</Notice>}
        {periods.length > 1 && (
          <SelectField label={t('period')} value={periodId} onChange={(e) => setPeriodId(e.target.value)}>
            {periods.map((p) => (
              <option key={p.id} value={p.id}>{p.amapName} · {periodName(p.start, p.end, lang)}</option>
            ))}
          </SelectField>
        )}
        {!loading && periods.length === 0 && <Notice>{t('noPeriod')}</Notice>}

        {view === 'subscribe' && offers && (
          <>
            {period && <p className="sub-hint">{periods.length === 1 && <strong>{periodName(period.start, period.end, lang)} · </strong>}{t('intro')}</p>}
            {offers.offers.length === 0 ? <Notice>{t('noOffers')}</Notice> : (
              <OrderForm offers={offers} mine={mine} optionLabel={optionLabel} errorText={errorText}
                onSaved={async () => { await reload(periodId); setToast('saved') }} />
            )}
          </>
        )}

        {view === 'mine' && offers && (
          mine.length === 0 ? (
            <Card>
              <p className="sub-hint">{t('mineEmpty')}</p>
              <p><Button onClick={() => window.location.assign('/coproducer')}>{t('goSubscribe')}</Button></p>
            </Card>
          ) : (
            <>
              {mine.map((s) => {
                const farm = offers.offers.find((o) => o.periodOfferId === s.periodOfferId)
                const option = farm?.paymentOptions.find((o) => o.id === s.paymentOptionId)
                const name = (offerId: string) => farm?.items.find((i) => i.offerId === offerId)?.name ?? '—'
                return (
                  <Card key={s.id} title={farm?.producer.name ?? '—'}
                    aside={<>{option && <Badge>{t('paymentOf', { option: optionLabel(option) })}</Badge>}{' '}
                      {farm && <Button variant="link" onClick={() => window.location.assign(`/coproducer#farm-${farm.periodOfferId}`)}>{locked(s) ? t('viewOnly') : t('view')}</Button>}</>}>
                    <Table columns={[t('colDate'), t('product'), t('colQuantity'), t('colValue')]}>
                      {s.lines.map((l) => (
                        <tr key={key(l.offerId, l.deliveryDateId)}>
                          <td>{formatDate(dateOf(l.deliveryDateId))}</td>
                          <td>{name(l.offerId)}</td>
                          <td className="sub-num">{l.subscribedQuantity}</td>
                          <td className="sub-num">{formatMoney(l.value.cents)}</td>
                        </tr>
                      ))}
                      <tr><td colSpan={3}><strong>{t('total')}</strong></td><td className="sub-num"><strong>{formatMoney(s.total.cents)}</strong></td></tr>
                    </Table>
                    {s.payment && (
                      <div className="sub-pay">
                        <span>{t('paid')} <strong>{formatMoney(s.payment.paid.cents)}</strong></span>
                        <span>{t('toPay')} <strong>{formatMoney(Math.max(0, s.payment.remaining.cents))}</strong></span>
                        {s.payment.pending.cents > 0 && <Badge tone="warning">{t('pendingReference')}: {formatMoney(s.payment.pending.cents)}</Badge>}
                        {s.payment.dueNow.cents > 0 && s.payment.cardPayments && (
                          <Button disabled={paying !== ''} onClick={() => pay(s)}>{t('payNow', { value: formatMoney(s.payment.dueNow.cents) })}</Button>
                        )}
                        {s.payment.remaining.cents <= 0 && <Badge tone="success">{t('allPaid')}</Badge>}
                      </div>
                    )}
                  </Card>
                )
              })}
              <Card highlight>
                <div className="sub-foot"><strong>{t('mineTotal')}</strong><span className="sub-total">{formatMoney(total)}</span></div>
              </Card>
              {mine.some((s) => s.payment?.cardPayments) && <p className="sub-hint">{t('testMode')}</p>}
            </>
          )
        )}
      </div>

      {toast && (
        <div className="sub-toast">
          <Notice>
            <span>{typeof toast === 'string' ? t(toast) : t('paymentRecorded', { value: formatMoney(toast.paid) })}</span>
            <Button variant="link" aria-label={t('closeMessage')} onClick={() => setToast(undefined)}>×</Button>
          </Notice>
        </div>
      )}
    </AppShell>
  )
}
