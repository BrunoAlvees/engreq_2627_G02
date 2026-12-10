import { useEffect, useState } from 'react'
import { useLanguage, useT } from '../i18n/language.ts'
import LanguageSwitch from '../i18n/LanguageSwitch.tsx'
import { useSession } from '../session/SessionContext.ts'
import { ApiError } from '../shared/apiError.ts'
import { api, periodName, type SubscriptionPeriod, weekday } from '../subscriptionPeriods/api.ts'
import { AppShell, Badge, Button, Card, Modal, Notice, PageHeader, SelectField, Table, formatDate, formatMoney } from '../ui'
import { type FarmOffer, type LineInput, type PaymentOption, type PeriodOffers, type Subscription, subscriptionsApi } from './api.ts'
import { type Key, messages } from './messages.ts'
import './subscriptions.css'

// US4: the co-producer subscribes to the producers' offers of an open period of their AMAP, one farm at a time
// (Bruno, 10/12): quantities per delivery date and when to pay, from the options the farm gives (US3).
// /coproducer lists the farms; /coproducer/mine lists the subscriptions with their value.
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
  const [open, setOpen] = useState<FarmOffer>()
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
  const subscriptionOf = (farm: FarmOffer) => mine.find((s) => s.periodOfferId === farm.periodOfferId)
  const locked = (s: Subscription) => s.lines.length > 0 && s.lines.map((l) => dateOf(l.deliveryDateId)).sort()[0] <= today()
  const optionLabel = (o: PaymentOption) =>
    o.schedule === 'UPFRONT' ? t('payUpfront') : o.schedule === 'MONTHLY' ? t('payMonthly', { n: o.instalments }) : t('payPerDelivery')

  const done = async (message: 'saved' | 'cancelled') => {
    setOpen(undefined)
    setToast(message)
    await reload(periodId).catch(setError)
  }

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
            {period && periods.length === 1 && <p className="sub-hint"><strong>{periodName(period.start, period.end, lang)}</strong> · {t('intro')}</p>}
            {period && periods.length > 1 && <p className="sub-hint">{t('intro')}</p>}
            {offers.offers.length === 0 && <Notice>{t('noOffers')}</Notice>}
            <div className="sub-farms">
              {offers.offers.map((farm) => {
                const s = subscriptionOf(farm)
                return (
                  <Card key={farm.periodOfferId} highlight={!!s}>
                    <div className="sub-farm">
                      <div className="sub-farm-head">
                        {farm.producer.photoUrl && <img src={farm.producer.photoUrl} alt="" />}
                        <h2>{farm.producer.name}</h2>
                      </div>
                      <ul>
                        {farm.items.slice(0, 4).map((i) => <li key={i.offerId}>{i.name} · {formatMoney(i.referencePrice.cents)}</li>)}
                        {farm.items.length > 4 && <li>…</li>}
                      </ul>
                      <div className="sub-farm-foot">
                        {s ? <Badge tone="success">{t('subscribed')} · {formatMoney(s.total.cents)}</Badge> : <span className="sub-hint">{farm.items.length === 1 ? t('oneItem') : t('items', { n: farm.items.length })}</span>}
                        <Button variant={s ? 'secondary' : 'primary'} onClick={() => setOpen(farm)}>
                          {s ? (locked(s) ? t('viewOnly') : t('view')) : t('subscribe')}
                        </Button>
                      </div>
                    </div>
                  </Card>
                )
              })}
            </div>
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
                      {farm && <Button variant="link" onClick={() => setOpen(farm)}>{locked(s) ? t('viewOnly') : t('view')}</Button>}</>}>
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

      {open && offers && (
        <FarmModal
          farm={open}
          dates={offers.deliveryDates}
          existing={subscriptionOf(open)}
          locked={(() => { const s = subscriptionOf(open); return !!s && locked(s) })()}
          optionLabel={optionLabel}
          errorText={errorText}
          onClose={() => setOpen(undefined)}
          onSubmit={async (body) => {
            const s = subscriptionOf(open)
            if (s) await subscriptionsApi.change(s.id, body)
            else await subscriptionsApi.subscribe(periodId, { periodOfferId: open.periodOfferId, ...body })
            await done('saved')
          }}
          onCancel={async () => {
            const s = subscriptionOf(open)
            if (!s || !confirm(t('confirmCancel', { farm: open.producer.name }))) return
            await subscriptionsApi.cancel(s.id)
            await done('cancelled')
          }}
        />
      )}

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

// One farm: a grid of quantities (rows: products; columns: delivery dates) and the payment option.
function FarmModal(props: {
  farm: FarmOffer
  dates: { id: string; date: string }[]
  existing?: Subscription
  locked: boolean
  optionLabel: (o: PaymentOption) => string
  errorText: (e: unknown) => string
  onClose: () => void
  onSubmit: (body: { paymentOptionId: string; lines: LineInput[] }) => Promise<void>
  onCancel: () => Promise<void>
}) {
  const { lang } = useLanguage()
  const t = useT(messages)
  const { farm, existing } = props
  // Only the dates on which the farm delivers something.
  const dates = props.dates.filter((d) => farm.items.some((i) => i.deliveryDateIds.includes(d.id)))
  const [qty, setQty] = useState<Record<string, string>>(() =>
    Object.fromEntries((existing?.lines ?? []).map((l) => [key(l.offerId, l.deliveryDateId), String(l.subscribedQuantity)])),
  )
  const [optionId, setOptionId] = useState(existing?.paymentOptionId ?? (farm.paymentOptions.length === 1 ? farm.paymentOptions[0].id : ''))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>()
  const now = today()
  const editable = (dateId: string, offered: boolean) => offered && !props.locked && (dates.find((d) => d.id === dateId)?.date ?? '') > now

  const lines: LineInput[] = []
  for (const item of farm.items) {
    for (const d of dates) {
      const n = Number(qty[key(item.offerId, d.id)] ?? '')
      if (qty[key(item.offerId, d.id)] && n !== 0) lines.push({ offerKind: item.offerKind, offerId: item.offerId, deliveryDateId: d.id, quantity: n })
    }
  }
  const total = lines.reduce((sum, l) => sum + l.quantity * (farm.items.find((i) => i.offerId === l.offerId)?.referencePrice.cents ?? 0), 0)
  const firstDate = dates.find((d) => lines.some((l) => l.deliveryDateId === d.id))
  const firstValue = firstDate
    ? lines.filter((l) => l.deliveryDateId === firstDate.id).reduce((sum, l) => sum + l.quantity * (farm.items.find((i) => i.offerId === l.offerId)?.referencePrice.cents ?? 0), 0)
    : 0
  const detail = (o: PaymentOption) =>
    total === 0 ? '' : o.schedule === 'MONTHLY' ? t('perInstalment', { value: formatMoney(Math.round(total / o.instalments)) })
      : o.schedule === 'PER_DELIVERY' ? t('firstDelivery', { value: formatMoney(firstValue) }) : formatMoney(total)

  const setAll = (offerId: string, value: string) =>
    setQty((q) => {
      const next = { ...q }
      const item = farm.items.find((i) => i.offerId === offerId)!
      for (const d of dates) if (editable(d.id, item.deliveryDateIds.includes(d.id))) next[key(offerId, d.id)] = value
      return next
    })

  const run = async (action: () => Promise<void>) => {
    try {
      setBusy(true)
      setError(undefined)
      await action()
    } catch (e) {
      setError(e)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal title={farm.producer.name} hint={props.locked ? t('locked') : t('modalHint')} closeLabel={t('close')} onClose={props.onClose}>
      <div className="sub-grid-wrap">
        <table className="sub-grid">
          <thead>
            <tr>
              <th>{t('product')}</th>
              {dates.map((d) => (
                <th key={d.id}>{formatDate(d.date)}<small>{weekday(d.date, lang)}</small></th>
              ))}
              {dates.length > 1 && !props.locked && <th>{t('sameOnAll')}</th>}
            </tr>
          </thead>
          <tbody>
            {farm.items.map((item) => (
              <tr key={item.offerId}>
                <td>{item.name}<small>{formatMoney(item.referencePrice.cents)}</small></td>
                {dates.map((d) => {
                  const offered = item.deliveryDateIds.includes(d.id)
                  const k = key(item.offerId, d.id)
                  if (!offered) return <td key={d.id} className="sub-na">{t('notOffered')}</td>
                  if (!editable(d.id, offered)) {
                    return <td key={d.id} className="sub-na">{qty[k] ?? (d.date <= now ? t('passed') : '0')}</td>
                  }
                  return (
                    <td key={d.id}>
                      <input type="number" min={0} step={1} inputMode="numeric" value={qty[k] ?? ''} placeholder="0"
                        aria-label={`${item.name}, ${formatDate(d.date)}`}
                        onChange={(e) => setQty((q) => ({ ...q, [k]: e.target.value }))} />
                    </td>
                  )
                })}
                {dates.length > 1 && !props.locked && (
                  <td>
                    <input type="number" min={0} step={1} inputMode="numeric" placeholder="—" aria-label={`${item.name}, ${t('sameOnAll')}`}
                      onChange={(e) => setAll(item.offerId, e.target.value)} />
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <fieldset className="sub-options" disabled={props.locked} style={{ border: 0, padding: 0 }}>
        <legend><strong>{t('howToPay')}</strong></legend>
        {farm.paymentOptions.map((o) => (
          <label key={o.id} className={o.id === optionId ? 'is-chosen' : undefined}>
            <input type="radio" name="payment" checked={o.id === optionId} onChange={() => setOptionId(o.id)} />
            <span>{props.optionLabel(o)}</span>
            <small>{detail(o)}</small>
          </label>
        ))}
      </fieldset>

      {error !== undefined && <Notice tone="error">{props.errorText(error)}</Notice>}

      <div className="sub-foot">
        <div><span className="sub-hint">{t('total')} </span><span className="sub-total">{formatMoney(total)}</span></div>
        {!props.locked && (
          <div className="sub-actions">
            {existing && <Button variant="secondary" disabled={busy} onClick={() => run(props.onCancel)}>{t('cancelSubscription')}</Button>}
            <Button disabled={busy} onClick={() => run(() => props.onSubmit({ paymentOptionId: optionId, lines }))}>
              {existing ? t('save') : t('subscribe')}
            </Button>
          </div>
        )}
      </div>
    </Modal>
  )
}
