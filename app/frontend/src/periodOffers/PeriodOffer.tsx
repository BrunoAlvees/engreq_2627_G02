import { useEffect, useState } from 'react'
import { useLanguage, useT } from '../i18n/language.ts'
import LanguageSwitch from '../i18n/LanguageSwitch.tsx'
import { api as catalogueApi, type Catalogue, type Producer } from '../catalogue/api.ts'
import { type AMAP, api as periodsApi, periodName, type SubscriptionPeriod, weekday } from '../subscriptionPeriods/api.ts'
import { AppShell, Badge, Button, Card, Notice, PageHeader, SelectField, TextField, formatDate, formatMoney } from '../ui'
import { api, ApiError, type PaymentOptionInput, type PeriodOffer as Offer } from './api.ts'
import { type Key, messages } from './messages.ts'
import './periodOffer.css'
import { farmsWith } from '../session/api.ts'
import { useSession } from '../session/SessionContext.ts'

// What the producer ticks: for each catalogue item ("simple:<id>" or "composite:<id>"), the delivery dates.
type Selection = Record<string, string[]>
// When the co-producer can pay (D14, decided by Bruno 09/12): the producer ticks the schedules it accepts; for
// monthly payment, the number of instalments stays text while typing.
interface Payment {
  upfront: boolean
  monthly: boolean
  monthlyInstalments: string
  perDelivery: boolean
}
const noPayment: Payment = { upfront: false, monthly: false, monthlyInstalments: '6', perDelivery: false }

const keyOf = (kind: string, id: string) => `${kind}:${id}`
const emptyCatalogue: Catalogue = { products: [], simple: [], composite: [] }

// US3: the producer creates its offer in a subscription period that the AMAP management opened (US2):
// which catalogue items (US1) on which delivery dates, and how the co-producer can pay (in full or in instalments).
// Built with the base components in src/ui; look of the TP1 mockups D06 and D05. Texts in PT and EN (NFR-13).
// T6: the producer is one of the signed-in person's farms (OFFER permission); the AMAPs are the ones it supplies.
// Redesign (Bruno, 09/12): the choices only show when there is a choice (one farm, one AMAP or one open period are
// taken directly); each catalogue item is a row with its delivery dates as buttons instead of a wide table; a bar at
// the bottom sums up the offer and saves it. Same data and same requests as before (Leonor's US3).
// What is sent: one PaymentOption per ticked schedule.
function paymentOptions(p: Payment): PaymentOptionInput[] {
  const options: PaymentOptionInput[] = []
  if (p.upfront) options.push({ schedule: 'UPFRONT', instalments: 1 })
  if (p.monthly) options.push({ schedule: 'MONTHLY', instalments: Number(p.monthlyInstalments) })
  if (p.perDelivery) options.push({ schedule: 'PER_DELIVERY', instalments: 1 })
  return options
}

export default function PeriodOffer() {
  const { lang } = useLanguage()
  const t = useT(messages)
  const query = new URLSearchParams(location.search)
  const me = useSession()
  const producers: Producer[] = farmsWith(me, 'OFFER').map((p) => ({ ...p, email: null }))
  const [amaps, setAmaps] = useState<AMAP[]>([])
  const [producerId, setProducerId] = useState(query.get('producer') ?? (producers.length === 1 ? producers[0].id : ''))
  const [amapId, setAmapId] = useState(query.get('amap') ?? '')
  const [periodId, setPeriodId] = useState(query.get('period') ?? '')
  const [periods, setPeriods] = useState<SubscriptionPeriod[]>([])
  const [catalogue, setCatalogue] = useState<Catalogue>(emptyCatalogue)
  const [offer, setOffer] = useState<Offer>()
  const [selection, setSelection] = useState<Selection>({})
  const [payment, setPayment] = useState<Payment>(noPayment)
  const [saved, setSaved] = useState(false)
  const [saving, setSaving] = useState(false)
  const [broken, setBroken] = useState<string[]>([])
  // The error is kept as it came and translated when shown, so it follows a change of language.
  const [error, setError] = useState<unknown>()

  const openPeriods = periods.filter((p) => p.status === 'OPEN')
  const period = openPeriods.find((p) => p.id === periodId)
  const producerName = producers.find((p) => p.id === producerId)?.name ?? ''
  const amapName = amaps.find((a) => a.id === amapId)?.name ?? ''

  // The AMAPs this farm actively supplies (P6): only their periods can have its offer.
  useEffect(() => {
    setAmaps([])
    if (producerId)
      catalogueApi
        .amapsOf(producerId)
        .then((list) => {
          const active = list.filter((s) => s.active).map((s) => s.amap)
          setAmaps(active)
          if (active.length === 1) setAmapId((current) => current || active[0].id)
        })
        .catch(setError)
  }, [producerId])

  useEffect(() => {
    setPeriods([])
    if (amapId)
      periodsApi
        .periods(amapId)
        .then((list) => {
          setPeriods(list)
          const open = list.filter((p) => p.status === 'OPEN')
          if (open.length === 1) setPeriodId((current) => current || open[0].id)
        })
        .catch(setError)
  }, [amapId])

  useEffect(() => {
    setCatalogue(emptyCatalogue)
    if (producerId) catalogueApi.catalogue(producerId).then(setCatalogue).catch(setError)
  }, [producerId])

  // Show the producer's existing offer in this period (if any), ready to change.
  useEffect(() => {
    setOffer(undefined)
    setSelection({})
    setPayment(noPayment)
    if (!producerId || !periodId) return
    api
      .list(producerId, periodId)
      .then(([existing]) => {
        if (!existing) return
        setOffer(existing)
        setSelection(Object.fromEntries(existing.lines.map((l) => [keyOf(l.offerKind, l.offerId), l.deliveryDateIds])))
        const monthly = existing.paymentOptions.find((o) => o.schedule === 'MONTHLY')
        setPayment({
          upfront: existing.paymentOptions.some((o) => o.schedule === 'UPFRONT'),
          monthly: !!monthly,
          monthlyInstalments: String(monthly?.instalments ?? 6),
          perDelivery: existing.paymentOptions.some((o) => o.schedule === 'PER_DELIVERY'),
        })
      })
      .catch(setError)
  }, [producerId, periodId])

  const errorText = (e: unknown) => {
    const key = `err_${e instanceof ApiError ? e.code : 'UNKNOWN'}`
    return key in messages[lang] ? t(key as Key) : t('err_UNKNOWN')
  }

  const toggle = (key: string, dateId: string) => {
    setSaved(false)
    setSelection((current) => {
      const chosen = current[key] ?? []
      return { ...current, [key]: chosen.includes(dateId) ? chosen.filter((d) => d !== dateId) : [...chosen, dateId] }
    })
  }
  const toggleAll = (key: string, all: string[]) => {
    setSaved(false)
    setSelection((current) => ({ ...current, [key]: (current[key] ?? []).length === all.length ? [] : all }))
  }
  const changePayment = (change: Partial<Payment>) => {
    setSaved(false)
    setPayment((current) => ({ ...current, ...change }))
  }

  const onSave = async () => {
    setSaving(true)
    try {
      setError(undefined)
      const input = {
        // only the items with at least one date; the rest are not part of the offer
        lines: Object.entries(selection)
          .filter(([, dates]) => dates.length > 0)
          .map(([key, deliveryDateIds]) => {
            const [offerKind, offerId] = key.split(':')
            return { offerKind: offerKind as 'simple' | 'composite', offerId, deliveryDateIds }
          }),
        paymentOptions: paymentOptions(payment),
      }
      setOffer(offer ? await api.update(producerId, offer.id, input) : await api.create(producerId, periodId, input))
      setSaved(true)
    } catch (e) {
      setSaved(false)
      setError(e)
    } finally {
      setSaving(false)
    }
  }

  const items = [
    ...catalogue.composite.map((b) => ({
      key: keyOf('composite', b.id),
      name: b.name,
      detail: b.description,
      photo: b.photoUrl,
      price: b.referencePrice.cents,
      kind: 'basket' as const,
    })),
    ...catalogue.simple.map((o) => ({
      key: keyOf('simple', o.id),
      name: o.product?.name ?? '?',
      detail: `${o.packaging.amount} ${o.packaging.unit}`,
      photo: o.product?.photoUrl ?? '',
      price: o.referencePrice.cents,
      kind: 'simple' as const,
    })),
  ]
  const dates = period?.deliveryDates ?? []
  const dateIds = dates.map((d) => d.id)

  const chosenItems = items.filter((item) => (selection[item.key] ?? []).length > 0)
  const deliveries = chosenItems.reduce((n, item) => n + (selection[item.key] ?? []).length, 0)
  const validOptions = paymentOptions(payment).length
  const showChoices = producers.length !== 1 || amaps.length !== 1

  return (
    <AppShell role="producer" active="offer" user={{ name: producerName || t('producer'), detail: amapName }}>
      <PageHeader eyebrow={t('eyebrow')} title={t('title')} actions={<LanguageSwitch />} />

      {error !== undefined && (
        <div className="offer-toast">
          <Notice tone="error">
            <span>{errorText(error)}</span>
            <Button variant="link" onClick={() => setError(undefined)} aria-label={t('close')}>×</Button>
          </Notice>
        </div>
      )}

      <Card>
        {showChoices && (
          <div className="offer-inline">
            <SelectField label={t('chooseProducer')} value={producerId} onChange={(e) => { setProducerId(e.target.value); setAmapId(''); setPeriodId('') }}>
              <option value="">{t('chooseProducerPlaceholder')}</option>
              {producers.map((p) => (<option key={p.id} value={p.id}>{p.name}</option>))}
            </SelectField>
            <SelectField label={t('chooseAmap')} value={amapId} onChange={(e) => { setAmapId(e.target.value); setPeriodId('') }}>
              <option value="">{t('chooseAmapPlaceholder')}</option>
              {amaps.map((a) => (<option key={a.id} value={a.id}>{a.name}</option>))}
            </SelectField>
          </div>
        )}
        {producerId && amapId && (
          <div className="offer-context">
            <p className="offer-for">{t('offerFor', { producer: producerName, amap: amapName })}</p>
            {openPeriods.length === 0 ? (
              <Notice>{t('noOpenPeriods')}</Notice>
            ) : (
              <>
                {openPeriods.length > 1 && !period && <p className="offer-hint offer-pick">{t('pickPeriod')}</p>}
                {openPeriods.length > 1 && (
                  <div className="ui-tabs" role="group" aria-label={t('choosePeriod')}>
                    {openPeriods.map((p) => (
                      <button key={p.id} type="button" className={`ui-tab ${p.id === periodId ? 'is-active' : ''}`} onClick={() => setPeriodId(p.id)}>
                        {periodName(p.start, p.end, lang)}
                      </button>
                    ))}
                  </div>
                )}
                {period && (
                  <div className="offer-period">
                    <strong>{periodName(period.start, period.end, lang)}</strong>
                    <span>{t('periodLine', { start: formatDate(period.start), end: formatDate(period.end), n: dates.length })}</span>
                    {offer && <Badge tone="success">{t('yourOffer')}</Badge>}
                  </div>
                )}
              </>
            )}
          </div>
        )}
        {(!producerId || !amapId) && <p className="offer-hint">{t('chooseFirst')}</p>}
      </Card>

      {producerId && period && (
        <>
          {offer && !offer.locked && !saved && <Notice>{t('existing')}</Notice>}
          {offer?.locked && (
            <Notice>
              <span>{t('locked')}</span>
              <Button variant="link" onClick={() => window.location.assign('/compositions')}>{t('goCompositions')}</Button>
            </Notice>
          )}

          {/* a disabled fieldset makes every date, option and field read-only at once */}
          <fieldset className="offer-lock" disabled={offer?.locked}>
          <section className="offer-section" aria-labelledby="offer-items">
            <div className="offer-section-head">
              <h2 id="offer-items">{t('stepItems')}</h2>
              <p className="offer-hint">{t('hint')}</p>
            </div>
            {items.length === 0 ? (
              <Card><p className="offer-hint">{t('emptyCatalogue')}</p></Card>
            ) : (
              (['basket', 'simple'] as const).map((kind) => {
                const group = items.filter((item) => item.kind === kind)
                if (group.length === 0) return null
                return (
                  <div key={kind} className="offer-group">
                    <h3>
                      {t(kind === 'basket' ? 'groupBaskets' : 'groupSimple')} <small>{group.length}</small>
                    </h3>
                    <ul className="offer-items">
                      {group.map((item) => {
                        const chosen = selection[item.key] ?? []
                        const all = dateIds.length > 0 && chosen.length === dateIds.length
                        return (
                          <li key={item.key} className={`ui-card offer-item ${chosen.length > 0 ? 'is-chosen' : ''}`}>
                            <div className="offer-item-head">
                              {item.photo && !broken.includes(item.photo) ? (
                                <img className="offer-thumb" src={item.photo} alt="" onError={() => setBroken((b) => [...b, item.photo])} />
                              ) : (
                                <span className="offer-thumb" aria-hidden="true">{item.name.charAt(0)}</span>
                              )}
                              <div className="offer-item-text">
                                <strong>{item.name}</strong>
                                <small>
                                  {item.detail && `${item.detail} · `}{formatMoney(item.price)}
                                </small>
                              </div>
                              <span className={`offer-count ${chosen.length > 0 ? 'is-on' : ''}`}>
                                {chosen.length > 0 ? t('datesChosen', { n: chosen.length, total: dateIds.length }) : t('notChosen')}
                              </span>
                              <Button variant="link" onClick={() => toggleAll(item.key, dateIds)} aria-label={`${all ? t('noDates') : t('allDates')}: ${item.name}`}>
                                {all ? t('noDates') : t('allDates')}
                              </Button>
                            </div>
                            <div className="offer-dates" role="group" aria-label={item.name}>
                              {dates.map((d) => {
                                const on = chosen.includes(d.id)
                                return (
                                  <button
                                    key={d.id}
                                    type="button"
                                    className={`offer-date ${on ? 'is-on' : ''}`}
                                    aria-pressed={on}
                                    aria-label={t('dateBox', { item: item.name, date: formatDate(d.date) })}
                                    onClick={() => toggle(item.key, d.id)}
                                  >
                                    <small>{weekday(d.date, lang)}</small>
                                    {formatDate(d.date).slice(0, 5)}
                                  </button>
                                )
                              })}
                            </div>
                          </li>
                        )
                      })}
                    </ul>
                  </div>
                )
              })
            )}
          </section>

          <section className="offer-section" aria-labelledby="offer-payment">
            <div className="offer-section-head">
              <h2 id="offer-payment">{t('stepPayment')}</h2>
              <p className="offer-hint">{t('paymentHint')}</p>
            </div>
            <Card>
              <div className="offer-pay" role="group" aria-label={t('stepPayment')}>
                <label className={`offer-pay-option ${payment.upfront ? 'is-on' : ''}`}>
                  <input type="checkbox" checked={payment.upfront} onChange={(e) => changePayment({ upfront: e.target.checked })} />
                  <span>
                    <strong>{t('payUpfront')}</strong>
                    <small>{t('payUpfrontHint')}</small>
                  </span>
                </label>
                <label className={`offer-pay-option ${payment.monthly ? 'is-on' : ''}`}>
                  <input type="checkbox" checked={payment.monthly} onChange={(e) => changePayment({ monthly: e.target.checked })} />
                  <span>
                    <strong>{t('payMonthly')}</strong>
                    <small>{t('payMonthlyHint')}</small>
                  </span>
                </label>
                <label className={`offer-pay-option ${payment.perDelivery ? 'is-on' : ''}`}>
                  <input type="checkbox" checked={payment.perDelivery} onChange={(e) => changePayment({ perDelivery: e.target.checked })} />
                  <span>
                    <strong>{t('payPerDelivery')}</strong>
                    <small>{t('payPerDeliveryHint')}</small>
                  </span>
                </label>
              </div>
              {payment.monthly && (
                <div className="offer-monthly">
                  <TextField
                    label={t('instalments')}
                    type="number"
                    min={2}
                    step={1}
                    value={payment.monthlyInstalments}
                    onChange={(e) => changePayment({ monthlyInstalments: e.target.value })}
                  />
                  <span className="offer-instalments">{t('nInstalments', { n: payment.monthlyInstalments || '…' })}</span>
                </div>
              )}
            </Card>
          </section>
          </fieldset>

          {!offer?.locked && <div className="offer-bar">
            <span aria-live="polite">
              {saved ? <strong>{t('saved')}</strong> : t('summary', { items: chosenItems.length, deliveries, options: validOptions })}
            </span>
            <Button onClick={() => void onSave()} disabled={saving} aria-busy={saving}>
              {saving ? t('saving') : offer ? t('saveChanges') : t('save')}
            </Button>
          </div>}
        </>
      )}
    </AppShell>
  )
}
