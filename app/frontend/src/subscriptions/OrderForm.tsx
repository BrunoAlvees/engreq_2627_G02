import { useEffect, useRef, useState } from 'react'
import { useLanguage, useT } from '../i18n/language.ts'
import { weekday } from '../subscriptionPeriods/api.ts'
import { Badge, Button, Notice, formatDate, formatMoney } from '../ui'
import { withAgreedPrices } from './agreedPrices.ts'
import { type FarmOffer, type LineInput, type OfferItem, type PaymentOption, type PeriodOffers, type Subscription, subscriptionsApi } from './api.ts'
import { type Key, messages } from './messages.ts'

// US4 subscription form, look of the TP1 mockup D10 / M06 ("replaces the Google Forms", Bruno 10/12): one page with
// every farm of the period, each product with its photo, its price and a − n + quantity per delivery; how to pay to
// each farm; a summary with the total and one button. Quantities can differ per date ("Quantidades diferentes por
// data"). Content from the domain model: Subscription per farm offer, lines per delivery date, a PaymentOption.

const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Lisbon' }).format(new Date())
const key = (offerId: string, dateId: string) => `${offerId}|${dateId}`
type Draft = Record<string, { qty: Record<string, number>; optionId: string }> // by periodOfferId

const draftFrom = (farms: FarmOffer[], mine: Subscription[]): Draft =>
  Object.fromEntries(
    farms.map((f) => {
      const s = mine.find((x) => x.periodOfferId === f.periodOfferId)
      return [f.periodOfferId, {
        qty: Object.fromEntries((s?.lines ?? []).map((l) => [key(l.offerId, l.deliveryDateId), l.subscribedQuantity])),
        optionId: s?.paymentOptionId ?? (f.paymentOptions.length === 1 ? f.paymentOptions[0].id : ''),
      }]
    }),
  )

export function OrderForm(props: {
  offers: PeriodOffers
  mine: Subscription[]
  optionLabel: (o: PaymentOption, instalments?: number) => string
  errorText: (e: unknown) => string
  onSaved: () => Promise<void>
  onReload: () => void // loads "my subscriptions" again (after a save that only partly succeeded)
}) {
  const { lang } = useLanguage()
  const t = useT(messages)
  const { offers, mine } = props
  const farms = withAgreedPrices(offers.offers, mine)
  const [draft, setDraft] = useState<Draft>(() => draftFrom(farms, mine))
  const [perDate, setPerDate] = useState<Set<string>>(new Set())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()
  // Farms whose unsaved quantities survive the next reload (they failed to save, review D6).
  const keep = useRef<Set<string>>(new Set())
  useEffect(() => {
    const kept = keep.current
    keep.current = new Set()
    setDraft((before) => {
      const next = draftFrom(farms, mine)
      for (const id of kept) if (before[id]) next[id] = before[id]
      return next
    })
  }, [offers, mine])
  // From "My subscriptions" (#farm-…): go to that farm.
  useEffect(() => {
    if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView({ block: 'start' })
  }, [])

  const now = today()
  const dateOf = (id: string) => offers.deliveryDates.find((d) => d.id === id)?.date ?? ''
  // The item's delivery dates as dd/mm, in order, shown under each product (Bruno, 15/12: the co-producer chooses
  // "em cada data", US4, so the dates must be visible without opening "Quantidades diferentes por data").
  const datesText = (item: OfferItem) =>
    item.deliveryDateIds.map(dateOf).filter(Boolean).sort().map((iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`).join(' · ')
  const existing = (f: FarmOffer) => mine.find((s) => s.periodOfferId === f.periodOfferId)
  // FR-17: after the period's subscription deadline nothing can be subscribed, changed or cancelled.
  const closed = !!offers.subscriptionDeadline && offers.subscriptionDeadline < now
  const locked = (f: FarmOffer) => {
    if (closed) return true
    const s = existing(f)
    return !!s && s.lines.length > 0 && s.lines.map((l) => dateOf(l.deliveryDateId)).sort()[0] <= now
  }
  const editableDates = (f: FarmOffer, item: OfferItem) => (locked(f) ? [] : item.deliveryDateIds.filter((id) => dateOf(id) > now))
  const qty = (f: FarmOffer, item: OfferItem, dateId: string) => draft[f.periodOfferId]?.qty[key(item.offerId, dateId)] ?? 0
  const perDelivery = (f: FarmOffer, item: OfferItem) => {
    const dates = locked(f) ? item.deliveryDateIds : editableDates(f, item)
    const values = new Set(dates.map((d) => qty(f, item, d)))
    return values.size === 1 ? [...values][0] : null // null: different quantities on different dates
  }
  const itemTotal = (f: FarmOffer, item: OfferItem) =>
    item.deliveryDateIds.reduce((sum, d) => sum + qty(f, item, d) * item.referencePrice.cents, 0)
  const farmTotal = (f: FarmOffer) => f.items.reduce((sum, i) => sum + itemTotal(f, i), 0)
  const linesOf = (f: FarmOffer): LineInput[] =>
    f.items.flatMap((i) => i.deliveryDateIds.filter((d) => qty(f, i, d) > 0).map((d) => ({ offerKind: i.offerKind, offerId: i.offerId, deliveryDateId: d, quantity: qty(f, i, d) })))
  const changed = (f: FarmOffer) => {
    const s = existing(f)
    const before = (s?.lines ?? []).map((l) => `${key(l.offerId, l.deliveryDateId)}=${l.subscribedQuantity}`).sort().join()
    const after = linesOf(f).map((l) => `${key(l.offerId, l.deliveryDateId)}=${l.quantity}`).sort().join()
    return before !== after || (!!s && after !== '' && s.paymentOptionId !== draft[f.periodOfferId]?.optionId)
  }

  // What is saved, to show what a change does before it is saved (Bruno, 10/12: "not explicit enough").
  const savedQty = (f: FarmOffer, item: OfferItem, dateId: string) =>
    existing(f)?.lines.find((l) => l.offerId === item.offerId && l.deliveryDateId === dateId)?.subscribedQuantity ?? 0
  const itemChanged = (f: FarmOffer, item: OfferItem) =>
    !!existing(f) && item.deliveryDateIds.some((d) => qty(f, item, d) !== savedQty(f, item, d))
  const savedTotal = (f: FarmOffer) => existing(f)?.total.cents ?? 0

  const setQty = (f: FarmOffer, item: OfferItem, dates: string[], n: number) =>
    setDraft((d) => {
      const farm = d[f.periodOfferId]
      const next = { ...farm.qty }
      for (const date of dates) next[key(item.offerId, date)] = Math.max(0, n)
      return { ...d, [f.periodOfferId]: { ...farm, qty: next } }
    })
  const setOption = (f: FarmOffer, optionId: string) =>
    setDraft((d) => ({ ...d, [f.periodOfferId]: { ...d[f.periodOfferId], optionId } }))
  const togglePerDate = (offerId: string) =>
    setPerDate((s) => { const n = new Set(s); if (n.has(offerId)) n.delete(offerId); else n.add(offerId); return n })

  const packaging = (item: OfferItem) => {
    if (!item.packaging) return t('basket')
    const { amount, unit } = item.packaging
    const plural = amount !== 1 && ['UNIT', 'DOZEN', 'BUNCH'].includes(unit) ? 'S' : ''
    const k = `unit_${unit}${plural}`
    return `${amount.toLocaleString(lang === 'pt' ? 'pt-PT' : 'en-GB')} ${k in messages[lang] ? t(k as Key) : unit.toLowerCase()}`
  }
  const firstChosen = (f: FarmOffer) => offers.deliveryDates.find((d) => f.items.some((i) => qty(f, i, d.id) > 0))
  // The real number of instalments, as the server will plan them (fewer when the first delivery is late, D18).
  const instalments = (f: FarmOffer, o: PaymentOption) => {
    const first = firstChosen(f)
    return (first && o.instalmentsByFirstDelivery?.[first.id]) || o.instalments
  }
  const paymentDetail = (f: FarmOffer, o: PaymentOption) => {
    const total = farmTotal(f)
    if (total === 0) return ''
    // Same rounding as the server: up, the last instalment takes the rest.
    if (o.schedule === 'MONTHLY') return t('perInstalment', { value: formatMoney(Math.ceil(total / instalments(f, o))) })
    if (o.schedule === 'PER_DELIVERY') {
      const first = firstChosen(f)
      const value = first ? f.items.reduce((sum, i) => sum + qty(f, i, first.id) * i.referencePrice.cents, 0) : 0
      return t('firstDelivery', { value: formatMoney(value) })
    }
    return formatMoney(total)
  }

  const toSave = farms.filter((f) => !locked(f) && changed(f))
  const total = farms.reduce((sum, f) => sum + farmTotal(f), 0)

  const save = async () => {
    setError(undefined)
    const missing = toSave.find((f) => linesOf(f).length > 0 && !draft[f.periodOfferId].optionId)
    if (missing) {
      setError(t('choosePayment', { farm: missing.producer.name }))
      document.getElementById(`pay-${missing.periodOfferId}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      return
    }
    const leaving = toSave.filter((f) => existing(f) && linesOf(f).length === 0)
    if (leaving.length > 0 && !confirm(t('confirmLeave', { farms: leaving.map((f) => f.producer.name).join(', ') }))) return
    const saved: FarmOffer[] = []
    try {
      setBusy(true)
      for (const f of toSave) {
        const s = existing(f)
        const lines = linesOf(f)
        const body = { paymentOptionId: draft[f.periodOfferId].optionId, lines }
        if (s && lines.length === 0) await subscriptionsApi.cancel(s.id)
        else if (s) await subscriptionsApi.change(s.id, body)
        else if (lines.length > 0) await subscriptionsApi.subscribe(offers.periodId, { periodOfferId: f.periodOfferId, ...body })
        saved.push(f)
      }
      await props.onSaved()
    } catch (e) {
      // Stay on the form with the error (onSaved goes to "My subscriptions" with the "saved" message).
      if (saved.length === 0) setError(props.errorText(e))
      else {
        // Farms are saved one by one: say which were, reload them from the server and keep the others' changes.
        setError(`${props.errorText(e)} ${t('partlySaved', { farms: saved.map((f) => f.producer.name).join(', ') })}`)
        keep.current = new Set(toSave.filter((f) => !saved.includes(f)).map((f) => f.periodOfferId))
        props.onReload()
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="sub-order">
      <div className="sub-stack">
        {farms.map((f) => {
          const isLocked = locked(f)
          const farmSum = farmTotal(f)
          return (
            <section key={f.periodOfferId} id={`farm-${f.periodOfferId}`} className="ui-card sub-farm-card">
              <header className="sub-farm-head">
                {f.producer.photoUrl && <img src={f.producer.photoUrl} alt="" />}
                <h2>{f.producer.name}</h2>
                {existing(f) && <Badge tone="success">{t('subscribed')}</Badge>}
                {isLocked && !closed && <Badge tone="warning">{t('lockedFarm')}</Badge>}
              </header>
              {f.items.map((item) => {
                const per = perDelivery(f, item)
                const dates = editableDates(f, item)
                const n = item.deliveryDateIds.length
                const open = perDate.has(item.offerId)
                const value = itemTotal(f, item)
                return (
                  <div key={item.offerId} className={`sub-item ${value > 0 ? 'is-chosen' : ''} ${itemChanged(f, item) ? 'is-changed' : ''}`}>
                    <img className="sub-item-photo" src={item.photoUrl} alt="" loading="lazy" />
                    <div className="sub-item-text">
                      <span><strong>{item.name}</strong> <span className="sub-item-pack">· {packaging(item)}</span>
                        {itemChanged(f, item) && <> <Badge tone="warning">{t('changed')}</Badge></>}</span>
                      {item.description && <small className="sub-item-desc">{item.description}</small>}
                      <small>{t('each', { price: formatMoney(item.referencePrice.cents) })} · {n === 1 ? t('oneDelivery') : t('deliveries', { n })}
                        {n > 1 && dates.length > 0 && (
                          <> · <button type="button" className="sub-linklike" onClick={() => togglePerDate(item.offerId)}>
                            {open ? t('hideDates') : t('adjustDates')}</button></>
                        )}
                      </small>
                      <small className="sub-item-dates">{t('onDates', { dates: datesText(item) })}</small>
                    </div>
                    <div className="sub-item-qty">
                      {!open && <Stepper t={t} value={per} label={`${item.name}, ${t('perDelivery')}`} disabled={dates.length === 0}
                        onChange={(v) => setQty(f, item, dates, v)} />}
                      {!open && <small>{t('perDelivery')}</small>}
                    </div>
                    <div className="sub-item-value">
                      {value > 0 ? formatMoney(value) : '—'}
                      {itemChanged(f, item) && <small className="sub-was">{t('wasValue', { value: formatMoney(item.deliveryDateIds.reduce((sum, d) => sum + savedQty(f, item, d) * item.referencePrice.cents, 0)) })}</small>}
                    </div>
                    {open && (
                      <div className="sub-dates">
                        {item.deliveryDateIds.map((d) => (
                          <div key={d} className="sub-date">
                            <span>{formatDate(dateOf(d))}<small>{weekday(dateOf(d), lang)}</small></span>
                            <Stepper t={t} value={qty(f, item, d)} label={`${item.name}, ${formatDate(dateOf(d))}`} disabled={!dates.includes(d)}
                              onChange={(v) => setQty(f, item, [d], v)} />
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )
              })}
              {farmSum > 0 && (
                <fieldset id={`pay-${f.periodOfferId}`} className="sub-options" disabled={isLocked}>
                  <legend>{t('payFarm', { farm: f.producer.name })}</legend>
                  {f.paymentOptions.map((o) => (
                    <label key={o.id} className={o.id === draft[f.periodOfferId]?.optionId ? 'is-chosen' : undefined}>
                      <input type="radio" name={`pay-${f.periodOfferId}`} checked={o.id === draft[f.periodOfferId]?.optionId}
                        onChange={() => setOption(f, o.id)} />
                      <span>{props.optionLabel(o, instalments(f, o))}</span>
                      <small>{paymentDetail(f, o)}</small>
                    </label>
                  ))}
                </fieldset>
              )}
            </section>
          )
        })}
      </div>

      <aside className="ui-card sub-summary">
        <h2>{t('summary')}</h2>
        {total === 0 && toSave.length === 0 && !closed && <p className="sub-hint">{t('nothingChosen')}</p>}
        <ul>
          {farms.filter((f) => farmTotal(f) > 0 || existing(f)).map((f) => {
            const o = f.paymentOptions.find((x) => x.id === draft[f.periodOfferId]?.optionId)
            const pending = toSave.includes(f)
            // What will happen to this farm when saving: new subscription, change (with the value before), leave.
            const what = !pending ? undefined : !existing(f) ? t('newSubscription')
              : farmTotal(f) === 0 ? t('leaving') : t('wasValue', { value: formatMoney(savedTotal(f)) })
            return (
              <li key={f.periodOfferId} className={pending ? 'is-changed' : undefined}>
                <span>{f.producer.name}{o && farmTotal(f) > 0 && <small>{props.optionLabel(o, instalments(f, o))}</small>}
                  {what && <small className="sub-was">{what}</small>}</span>
                <strong>{formatMoney(farmTotal(f))}</strong>
              </li>
            )
          })}
        </ul>
        <div className="sub-summary-total"><span>{t('periodTotal')}</span><span className="sub-total">{formatMoney(total)}</span></div>
        {error && <Notice tone="error">{error}</Notice>}
        {toSave.length > 0 && <Notice>{t('changesHint', { n: toSave.length })}</Notice>}
        <Button disabled={busy || toSave.length === 0} onClick={save}>
          {toSave.some((f) => existing(f)) ? t('saveChanges') : t('saveAll')}
        </Button>
        {toSave.length > 0 && (
          <Button variant="secondary" disabled={busy} onClick={() => setDraft(draftFrom(farms, mine))}>{t('discard')}</Button>
        )}
        <small className="sub-hint">{offers.subscriptionDeadline
          ? t(closed ? 'closedHint' : 'saveHintDeadline', { date: formatDate(offers.subscriptionDeadline) }) : t('saveHint')}</small>
      </aside>
    </div>
  )
}

// − n + control. Outside OrderForm so the buttons keep focus between clicks (keyboard users).
function Stepper(p: { t: (k: Key) => string; value: number | null; label: string; onChange: (n: number) => void; disabled?: boolean }) {
  return (
    <div className="sub-stepper" role="group" aria-label={p.label}>
      <button type="button" aria-label={`${p.t('less')}: ${p.label}`} disabled={p.disabled || (p.value ?? 0) <= 0}
        onClick={() => p.onChange((p.value ?? 1) - 1)}>−</button>
      <output aria-live="polite">{p.value ?? p.t('varies')}</output>
      {/* Different quantities on different dates (null): change them per date, "+" would set every date to 1. */}
      <button type="button" aria-label={`${p.t('more')}: ${p.label}`} disabled={p.disabled || p.value === null}
        onClick={() => p.onChange((p.value ?? 0) + 1)}>+</button>
    </div>
  )
}
