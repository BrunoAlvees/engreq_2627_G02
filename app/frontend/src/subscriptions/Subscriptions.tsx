import { useEffect, useState } from 'react'
import { useLanguage, useT } from '../i18n/language.ts'
import { useSession } from '../session/SessionContext.ts'
import { ApiError } from '../shared/apiError.ts'
import { api, periodName, type SubscriptionPeriod } from '../subscriptionPeriods/api.ts'
import { AppShell, Badge, Button, Card, Notice, PageHeader, SelectField, Table, formatDate, formatMoney } from '../ui'
import { type PaymentOption, type PaymentSummary, type PeriodOffers, type Subscription, subscriptionsApi } from './api.ts'
import { compositionsApi, type DateComposition } from '../basketCompositions/api.ts'
import { formatComposition } from '../basketCompositions/format.ts'
import { ExclusionsModal } from '../exclusions/ExclusionsModal.tsx'
import { messages as exclusionMessages } from '../exclusions/messages.ts'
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
  const tx = useT(exclusionMessages)
  const me = useSession()
  // T7 review: in an AMAP the person left, only "my subscriptions" (see and pay).
  const former = me.formerCoProducerOf ?? []
  const allAmaps = [...me.coProducerOf, ...former]
  const onlyFormer = me.coProducerOf.length === 0
  const view = onlyFormer || location.pathname.startsWith('/coproducer/mine') ? 'mine' : 'subscribe'
  const [periods, setPeriods] = useState<(SubscriptionPeriod & { amapName: string })[]>([])
  const [periodId, setPeriodId] = useState('')
  const [offers, setOffers] = useState<PeriodOffers>()
  const [mine, setMine] = useState<Subscription[]>([])
  // US8, AC4: what each basket brings on each delivery, per subscription.
  const [compositions, setCompositions] = useState<Record<string, DateComposition[]>>({})
  const [loading, setLoading] = useState(true)
  const [toast, setToast] = useState<'saved' | 'cancelled' | 'referenceIssued' | { paid: number }>()
  const [paying, setPaying] = useState('')
  const [refresh, setRefresh] = useState(0) // reloads after a payment is recorded
  const [error, setError] = useState<unknown>()
  // US9: the subscription whose "products I prefer not to receive" window is open.
  const [preferences, setPreferences] = useState<{ subscriptionId: string; farm: string }>()

  // The open periods of every AMAP the person is a co-producer of; the latest is chosen.
  useEffect(() => {
    Promise.all(allAmaps.map((a) => api.periods(a.id).then((ps) => ps.map((p) => ({ ...p, amapName: a.name })))))
      .then((lists) => {
        const openOnes = lists.flat().filter((p) => p.status === 'OPEN')
        setPeriods(openOnes)
        if (openOnes.length > 0) setPeriodId(openOnes[openOnes.length - 1].id)
        else setLoading(false)
      })
      .catch((e) => { setError(e); setLoading(false) })
  }, [me])

  // Back from Stripe (?subscription=…&checkout=…): the server checks with Stripe and records the payment.
  useEffect(() => {
    const params = new URLSearchParams(location.search)
    // After "Confirmar subscrição" the form brings the co-producer here, where the next step (paying) is.
    if (params.get('saved') === '1') {
      window.history.replaceState(null, '', location.pathname)
      setToast('saved')
      return
    }
    const id = params.get('subscription')
    const session = params.get('checkout')
    if (!id || !session) return
    // The session id stays in the address until the server has recorded the payment: if this call fails, reloading
    // the page tries again (recording the same session twice gives the same payment).
    subscriptionsApi.confirmPayment(id, session)
      .then((p) => {
        window.history.replaceState(null, '', location.pathname)
        // PENDING: a Multibanco reference was issued; the money is not in yet.
        setToast(p.status === 'PENDING' ? 'referenceIssued' : { paid: p.amount.cents })
        setRefresh((n) => n + 1)
      })
      .catch(setError)
  }, [])

  const pay = async (s: Subscription, scope: 'NEXT' | 'ALL') => {
    try {
      setPaying(s.id)
      setError(undefined)
      window.location.assign((await subscriptionsApi.checkout(s.id, scope)).checkoutUrl)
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

  useEffect(() => {
    let current = true
    const withBaskets = view === 'mine' ? mine.filter((s) => s.lines.some((l) => l.offerKind === 'composite')) : []
    // One answer that fails only hides that subscription's compositions (the lines and payments stay).
    Promise.allSettled(withBaskets.map((s) => compositionsApi.ofSubscription(s.id).then((r) => [s.id, r.compositions] as const)))
      .then((results) => {
        if (current) setCompositions(Object.fromEntries(results.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []))))
      })
    return () => { current = false }
  }, [mine, view])
  const compositionOf = (s: Subscription, offerId: string, dateId: string) =>
    compositions[s.id]?.find((c) => c.basket.id === offerId && c.deliveryDate.id === dateId)

  const errorText = (e: unknown) => {
    const k = `err_${e instanceof ApiError ? e.code : 'UNKNOWN'}`
    return k in messages[lang] ? t(k as Key) : t('err_UNKNOWN')
  }
  const dateOf = (id: string) => offers?.deliveryDates.find((d) => d.id === id)?.date ?? ''
  // FR-17: past the period's subscription deadline, nothing changes (the producers are planning the harvest).
  const closed = !!offers?.subscriptionDeadline && offers.subscriptionDeadline < today()
  const locked = (s: Subscription) =>
    closed || (s.lines.length > 0 && s.lines.map((l) => dateOf(l.deliveryDateId)).sort()[0] <= today())
  // instalments: the real number for this subscription when known (fewer than the option's when it starts late, D18).
  const optionLabel = (o: PaymentOption, instalments = o.instalments) =>
    o.schedule === 'UPFRONT' ? t('payUpfront') : o.schedule === 'MONTHLY' ? t('payMonthly', { n: instalments }) : t('payPerDelivery')

  const period = periods.find((p) => p.id === periodId)
  const left = !!period && former.some((a) => a.id === period.amapId)
  const amaps = allAmaps.map((a) => a.name).join(', ')
  const total = mine.reduce((sum, s) => sum + s.total.cents, 0)

  return (
    <AppShell role="coproducer" active={view === 'mine' ? 'my-subscriptions' : 'subscribe'} only={onlyFormer ? ['my-subscriptions', 'join', 'notifications'] : undefined} user={{ name: me.person.name, detail: amaps }}>
      <PageHeader eyebrow={t('kicker')} title={view === 'mine' ? t('titleMine') : t('titleSubscribe')} />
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

        {left && <Notice>{t('leftNotice')}</Notice>}

        {view === 'subscribe' && offers && !left && (
          <>
            {period && <p className="sub-hint">{periods.length === 1 && <strong>{periodName(period.start, period.end, lang)}{closed ? '' : ' · '}</strong>}{closed ? null : offers?.subscriptionDeadline ? t('introDeadline', { date: formatDate(offers.subscriptionDeadline) }) : t('intro')}</p>}
            {closed && offers?.subscriptionDeadline && <Notice>{t('closedNotice', { date: formatDate(offers.subscriptionDeadline) })}</Notice>}
            {offers.offers.length === 0 ? <Notice>{t('noOffers')}</Notice> : (
              <OrderForm offers={offers} mine={mine} optionLabel={optionLabel} errorText={errorText}
                onSaved={async () => window.location.assign('/coproducer/mine?saved=1')} onReload={() => setRefresh((n) => n + 1)} />
            )}
          </>
        )}

        {view === 'mine' && offers && (
          mine.length === 0 ? (
            <Card>
              <p className="sub-hint">{t('mineEmpty')}</p>
              {!left && <p><Button onClick={() => window.location.assign('/coproducer')}>{t('goSubscribe')}</Button></p>}
            </Card>
          ) : (
            <>
              {mine.map((s) => {
                const farm = offers.offers.find((o) => o.periodOfferId === s.periodOfferId)
                const option = farm?.paymentOptions.find((o) => o.id === s.paymentOptionId)
                const name = (offerId: string) => farm?.items.find((i) => i.offerId === offerId)?.name ?? '—'
                return (
                  <Card key={s.id} title={farm?.producer.name ?? '—'}
                    aside={<>{option && <Badge>{t('paymentOf', { option: optionLabel(option, s.payment?.plan.length || undefined) })}</Badge>}{' '}
                      {farm && !left && <Button variant="link" onClick={() => window.location.assign(`/coproducer#farm-${farm.periodOfferId}`)}>{locked(s) ? t('viewOnly') : t('view')}</Button>}
                      {/* US9: valid for every delivery until changed, so it stays open after the first delivery */}
                      {!left && s.lines.some((l) => l.offerKind === 'composite') && (
                        <Button variant="link" onClick={() => setPreferences({ subscriptionId: s.id, farm: farm?.producer.name ?? '—' })}>{tx('open')}</Button>
                      )}</>}>
                    <Table numeric={[2, 3]} columns={[t('colDate'), t('product'), t('colQuantity'), t('colValue')]}>
                      {s.lines.map((l) => (
                        <tr key={key(l.offerId, l.deliveryDateId)}>
                          <td>{formatDate(dateOf(l.deliveryDateId))}</td>
                          <td>
                            {name(l.offerId)}
                            {l.offerKind === 'composite' && compositionOf(s, l.offerId, l.deliveryDateId) && (
                              <div className="sub-hint sub-composition">{compositionOf(s, l.offerId, l.deliveryDateId)!.lines.length > 0
                                  ? formatComposition(compositionOf(s, l.offerId, l.deliveryDateId)!.lines, lang)
                                  : t('compositionNotPublished')}</div>
                            )}
                          </td>
                          <td className="sub-num">{l.subscribedQuantity}</td>
                          <td className="sub-num">{formatMoney(l.value.cents)}</td>
                        </tr>
                      ))}
                      <tr><td colSpan={3}><strong>{t('total')}</strong></td><td className="sub-num"><strong>{formatMoney(s.total.cents)}</strong></td></tr>
                    </Table>
                    {s.payment && <PaymentPanel p={s.payment} option={option} optionLabel={optionLabel} busy={paying !== ''} onPay={(scope) => pay(s, scope)} />}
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

      {preferences && <ExclusionsModal subscriptionId={preferences.subscriptionId} farm={preferences.farm} onClose={() => setPreferences(undefined)} />}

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

// What to pay to one farm (look of mockup D11): the next payment and its date, what is late, the plan of the chosen
// option, and the buttons to pay the next one or everything still due.
function PaymentPanel(props: {
  p: PaymentSummary
  option: PaymentOption | undefined
  optionLabel: (o: PaymentOption, instalments?: number) => string
  busy: boolean
  onPay: (scope: 'NEXT' | 'ALL') => void
}) {
  const t = useT(messages)
  const { p, option } = props
  const all = p.remaining.cents - p.pending.cents
  // What each payment of the plan is: the instalment number, or the delivery it pays.
  const what = (n: number, dueDate: string) =>
    option?.schedule === 'MONTHLY' ? t('instalmentN', { n: n + 1, of: p.plan.length })
      : option?.schedule === 'PER_DELIVERY' ? t('deliveryOf', { date: formatDate(dueDate) }) : t('wholePeriod')
  return (
    <div className="sub-paybox">
      <div className="sub-pay">
        <span>{t('paid')} <strong>{formatMoney(p.paid.cents)}</strong></span>
        <span>{t('toPay')} <strong>{formatMoney(Math.max(0, p.remaining.cents))}</strong></span>
        {p.overdue.cents > 0 && <Badge tone="warning">{t('overdueBy', { value: formatMoney(p.overdue.cents) })}</Badge>}
        {p.pending.cents > 0 && <Badge tone="warning">{t('pendingReference')}: {formatMoney(p.pending.cents)}</Badge>}
        {p.remaining.cents <= 0 && <Badge tone="success">{t('allPaid')}</Badge>}
      </div>
      {p.nextDueDate && p.dueNow.cents > 0 && (
        <p className="sub-next">{t(p.plan.some((i) => i.status === 'OVERDUE') ? 'latePayment' : 'nextPayment',
          { value: formatMoney(p.dueNow.cents), date: formatDate(p.nextDueDate) })}</p>
      )}
      {p.plan.length > 0 && (
        <div className="sub-plan">
          <h3>{t('planTitle')}{option && <small> · {props.optionLabel(option, p.plan.length)}</small>}</h3>
          <p className="sub-hint">{option?.schedule === 'MONTHLY' ? t('planMonthly') : option?.schedule === 'PER_DELIVERY' ? t('planPerDelivery') : t('planUpfront')}</p>
          <ul>
            {p.plan.map((i, n) => (
              <li key={n}>
                <span>{what(n, i.dueDate)}</span>
                <span>{t('dueBy', { date: formatDate(i.dueDate) })}</span>
                <span className="sub-num">{formatMoney(i.amount.cents)}</span>
                <Badge tone={i.status === 'PAID' ? 'success' : i.status === 'DUE' ? 'neutral' : 'warning'}>{t(`plan_${i.status}`)}</Badge>
              </li>
            ))}
          </ul>
        </div>
      )}
      {p.cardPayments && p.dueNow.cents > 0 && (
        <div className="sub-pay-actions">
          <Button disabled={props.busy} onClick={() => props.onPay('NEXT')}>{t('payNext', { value: formatMoney(p.dueNow.cents) })}</Button>
          {all > p.dueNow.cents && (
            <Button variant="secondary" disabled={props.busy} onClick={() => props.onPay('ALL')}>{t('payAll', { value: formatMoney(all) })}</Button>
          )}
        </div>
      )}
    </div>
  )
}
