import { useEffect, useState } from 'react'
import { api as catalogueApi, type Product } from '../catalogue/api.ts'
import { useLanguage, useT } from '../i18n/language.ts'
import { api as offersApi, type PeriodOffer } from '../periodOffers/api.ts'
import { farmsWith } from '../session/api.ts'
import { useSession } from '../session/SessionContext.ts'
import { type AMAP, api as periodsApi, periodName, type SubscriptionPeriod, weekday } from '../subscriptionPeriods/api.ts'
import { AppShell, Badge, Button, Card, Modal, Notice, PageHeader, SelectField, Table, TextField, formatDate } from '../ui'
import { ApiError, compositionsApi, type DateComposition, type DeliveredProduct, type Notification } from './api.ts'
import { formatComposition, formatQuantity, unitName } from './format.ts'
import { sumByProduct } from './totals.ts'
import { exclusionsApi, type OfferExclusions } from '../exclusions/api.ts'
import { formatExcluded } from '../exclusions/format.ts'
import { messages as exclusionMessages } from '../exclusions/messages.ts'
import { type Key, messages } from './messages.ts'
import './basketCompositions.css'
import '../exclusions/exclusions.css'

// US8 – basket composition on each delivery: "Como Produtor quero definir a composição de um cabaz (...) a sua
// composição pode alterar em cada entrega." No TP1 mockup has this screen; it follows the look of D05/D06 (tables and
// a window to edit), with the content of the domain model (D4: BasketComposition per DeliveryDate, BasketLine =
// Product × quantity). The farm is one of the signed-in person's farms with the OFFER permission (AC6).

type Editing = { composition: DateComposition; lines: { productId: string; amount: string }[] }
const amountOf = (value: string) => {
  const n = Number(value.trim().replace(',', '.'))
  return value.trim() !== '' && Number.isFinite(n) && n > 0 && Math.round(n * 1000) / 1000 === n ? n : undefined
}

export default function BasketCompositions() {
  const { lang } = useLanguage()
  const t = useT(messages)
  const tx = useT(exclusionMessages)
  const me = useSession()
  const farms = farmsWith(me, 'OFFER')
  const [producerId, setProducerId] = useState(() => (farms.length === 1 ? farms[0].id : ''))
  const [amaps, setAmaps] = useState<AMAP[]>([])
  const [amapId, setAmapId] = useState('')
  const [periods, setPeriods] = useState<SubscriptionPeriod[]>([])
  const [periodId, setPeriodId] = useState('')
  const [offer, setOffer] = useState<PeriodOffer | null>()
  const [compositions, setCompositions] = useState<DateComposition[]>([])
  const [planned, setPlanned] = useState<DeliveredProduct[]>([])
  const [delivered, setDelivered] = useState<DeliveredProduct[]>([])
  // AC12: the periods whose delivered quantities are added up; the chosen period until the producer picks others.
  const [summed, setSummed] = useState<string[]>([])
  const [restoring, setRestoring] = useState<DateComposition>()
  const [products, setProducts] = useState<Product[]>([])
  // US9 (AC3, AC4): what the subscribers prefer not to receive, per basket and date.
  const [exclusions, setExclusions] = useState<OfferExclusions>()
  const [editing, setEditing] = useState<Editing>()
  const [busy, setBusy] = useState('')
  const [done, setDone] = useState<{ saved: string } | { restored: string } | { notifications: Notification[] }>()
  // The error is kept as it came and translated when shown, so it follows a change of language.
  const [error, setError] = useState<unknown>()

  const farmName = farms.find((f) => f.id === producerId)?.name ?? ''
  const amapName = amaps.find((a) => a.id === amapId)?.name ?? ''

  // The AMAPs the farm supplies (P6); one is taken directly. The farm's products, for the composition (AC6).
  useEffect(() => {
    let current = true
    if (producerId) {
      periodsApi.amapsOf(producerId).then((supplies) => {
        if (!current) return
        const supplied = supplies.map((s) => s.amap)
        setAmaps(supplied)
        if (supplied.length === 1) setAmapId((chosen) => chosen || supplied[0].id)
      }).catch((e) => current && setError(e))
      catalogueApi.catalogue(producerId).then((c) => current && setProducts(c.products)).catch((e) => current && setError(e))
    }
    return () => { current = false }
  }, [producerId])

  // Only open periods have subscriptions (US4); the latest one is chosen.
  useEffect(() => {
    let current = true
    if (amapId) periodsApi.periods(amapId).then((all) => {
      if (!current) return
      const openPeriods = all.filter((p) => p.status === 'OPEN')
      setPeriods(openPeriods)
      if (openPeriods.length > 0) setPeriodId((chosen) => (openPeriods.some((p) => p.id === chosen) ? chosen : openPeriods[openPeriods.length - 1].id))
    }).catch((e) => current && setError(e))
    return () => { current = false }
  }, [amapId])

  // A farm has at most one offer per period (US3, AC4). `isCurrent` drops an answer that comes back after the farm or
  // the period changed, so the screen never shows another period's baskets.
  const load = async (producer: string, period: string, isCurrent: () => boolean = () => true) => {
    const [offers, toCome] = await Promise.all([offersApi.list(producer, period), compositionsApi.subscribed(producer, period)])
    const mine = offers[0] ?? null
    const [list, excluded] = mine
      ? await Promise.all([compositionsApi.list(producer, mine.id).then((r) => r.compositions), exclusionsApi.ofPeriodOffer(producer, mine.id).catch(() => undefined)]) // US9 is extra: if it fails, the compositions still show
      : [[], undefined]
    if (!isCurrent()) return
    setOffer(mine)
    setExclusions(excluded)
    setPlanned(toCome.products)
    setCompositions(list)
  }
  useEffect(() => {
    let current = true
    if (producerId && periodId) load(producerId, periodId, () => current).catch((e) => current && setError(e))
    return () => { current = false }
  }, [producerId, periodId])

  useEffect(() => { setSummed(periodId ? [periodId] : []) }, [periodId])
  useEffect(() => {
    let current = true
    setDelivered([])
    if (producerId) {
      Promise.all(summed.map((id) => compositionsApi.delivered(producerId, id)))
        .then((all) => current && setDelivered(all.flatMap((r) => r.products)))
        .catch((e) => current && setError(e))
    }
    return () => { current = false }
  }, [producerId, summed])

  const errorText = (e: unknown) => {
    const key = `err_${e instanceof ApiError ? e.code : 'UNKNOWN'}`
    return key in messages[lang] ? t(key as Key) : t('err_UNKNOWN')
  }
  const dateLabel = (iso: string) => `${weekday(iso, lang)} ${formatDate(iso)}`
  const unitOf = (productId: string) => products.find((p) => p.id === productId)?.unit ?? ''
  const unitLabel = (productId: string) => (unitOf(productId) ? unitName(unitOf(productId), lang) : '')

  // AC1: the window starts with the composition that applies on that date (own or the catalogue one).
  const edit = (c: DateComposition) => {
    setDone(undefined)
    setError(undefined)
    setEditing({ composition: c, lines: c.lines.map((l) => ({ productId: l.productId, amount: String(l.quantity.amount).replace('.', lang === 'pt' ? ',' : '.') })) })
  }
  const setLine = (i: number, change: Partial<Editing['lines'][number]>) =>
    setEditing((e) => e && { ...e, lines: e.lines.map((l, j) => (j === i ? { ...l, ...change } : l)) })
  const valid = !!editing && editing.lines.length > 0 &&
    editing.lines.every((l) => l.productId && unitOf(l.productId) && amountOf(l.amount) !== undefined) &&
    new Set(editing.lines.map((l) => l.productId)).size === editing.lines.length

  const save = () => {
    if (!editing || !valid) return
    const c = editing.composition
    setBusy('save')
    compositionsApi
      .define(producerId, offer!.id, c.basket.id, c.deliveryDate.id, editing.lines.map((l) => ({ productId: l.productId, quantity: { amount: amountOf(l.amount)!, unit: unitOf(l.productId) } })))
      .then(() => { setEditing(undefined); setDone({ saved: c.deliveryDate.date }); return load(producerId, periodId) })
      .catch(setError)
      .finally(() => setBusy(''))
  }

  // AC3: publishing tells the subscribers of that basket on that date; the answer says who was told.
  const publish = (c: DateComposition) => {
    setDone(undefined)
    setError(undefined)
    setBusy(`${c.basket.id}|${c.deliveryDate.id}`)
    compositionsApi
      .publish(producerId, offer!.id, c.basket.id, c.deliveryDate.id)
      .then((r) => { setDone({ notifications: r.notifications }); return load(producerId, periodId) })
      .catch(setError)
      .finally(() => setBusy(''))
  }

  // AC9: back to the catalogue composition of that date, after the producer confirms.
  const restore = (c: DateComposition) => {
    setDone(undefined)
    setError(undefined)
    setBusy('restore')
    compositionsApi
      .restore(producerId, offer!.id, c.basket.id, c.deliveryDate.id)
      .then(() => { setDone({ restored: c.deliveryDate.date }); return load(producerId, periodId) })
      .catch(setError)
      .finally(() => { setBusy(''); setRestoring(undefined) })
  }

  // US9, AC3: the subscribers of that date who prefer not to receive a product of its composition.
  const excludedOn = (c: DateComposition) =>
    exclusions?.baskets.find((b) => b.basket.id === c.basket.id)?.dates.find((d) => d.deliveryDateId === c.deliveryDate.id)?.excluded ?? []
  // US9, AC3 while editing: the products being chosen that a subscriber of that date prefers not to receive.
  const editingExcluded = !editing ? [] : (exclusions?.baskets.find((b) => b.basket.id === editing.composition.basket.id)
    ?.dates.find((d) => d.deliveryDateId === editing.composition.deliveryDate.id)?.subscribersExclusions ?? [])
    .filter((e) => editing.lines.some((l) => l.productId === e.product.id))
  const counts = exclusions?.baskets.flatMap((b) => b.counts.map((n) => ({ basket: b.basket, ...n }))) ?? []

  const status = (c: DateComposition) =>
    c.delivered ? <Badge>{t('delivered')}</Badge>
      : c.changedSincePublication ? <Badge tone="warning">{t('changedSincePublication')}</Badge>
      : c.publishedAt ? <Badge tone="success">{t('published')}</Badge>
      : c.own ? <Badge tone="warning">{t('notPublished')}</Badge>
      : <Badge>{t('fromCatalogue')}</Badge>

  const productsOnDates = (rows: DeliveredProduct[]) => (
    <Table numeric={[2]} columns={[t('colDate'), t('product'), t('quantity')]}>
      {[...rows].sort((a, b) => a.deliveryDate.date.localeCompare(b.deliveryDate.date)).map((d) => (
        <tr key={`${d.deliveryDate.id}|${d.productId}|${d.quantity.unit}`}>
          <td>{dateLabel(d.deliveryDate.date)}</td>
          <td>{d.productName}</td>
          <td className="comp-num">{formatQuantity(d.quantity, lang)}</td>
        </tr>
      ))}
    </Table>
  )

  return (
    <AppShell role="producer" active="compositions" user={{ name: farmName || t('kicker'), detail: amapName || '—' }}>
      <PageHeader eyebrow={`${t('kicker')}${farmName ? ` · ${farmName}` : ''}`} title={t('title')} />

      {error !== undefined && (
        <div className="comp-toast">
          <Notice tone="error">
            <span>{errorText(error)}</span>
            <Button variant="link" aria-label={t('closeMessage')} onClick={() => setError(undefined)}>×</Button>
          </Notice>
        </div>
      )}

      <div className="comp-stack">
        <Card>
          <div className="comp-pick">
            {farms.length > 1 && (
              <SelectField label={t('farm')} value={producerId} onChange={(e) => { setProducerId(e.target.value); setAmaps([]); setAmapId(''); setPeriods([]); setPeriodId(''); setOffer(undefined); setProducts([]); setCompositions([]); setExclusions(undefined); setPlanned([]); setEditing(undefined); setDone(undefined) }}>
                <option value="">{t('chooseFarm')}</option>
                {farms.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
              </SelectField>
            )}
            {amaps.length > 1 && (
              <SelectField label={t('amap')} value={amapId} onChange={(e) => { setAmapId(e.target.value); setPeriods([]); setPeriodId(''); setOffer(undefined); setCompositions([]); setExclusions(undefined); setPlanned([]); setDone(undefined) }}>
                <option value="">{t('chooseAmap')}</option>
                {amaps.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </SelectField>
            )}
            <SelectField label={t('period')} value={periodId} disabled={!amapId || periods.length === 0} onChange={(e) => setPeriodId(e.target.value)}>
              <option value="">{t('choosePeriod')}</option>
              {periods.map((p) => <option key={p.id} value={p.id}>{periodName(p.start, p.end, lang)}</option>)}
            </SelectField>
          </div>
          {(!producerId || !amapId) && <p className="comp-hint">{t('chooseFirst')}</p>}
          {amapId && periods.length === 0 && <p className="comp-hint">{t('noOpenPeriods')}</p>}
        </Card>

        {done && 'saved' in done && <Notice>{t('saved', { date: dateLabel(done.saved) })}</Notice>}
        {done && 'restored' in done && <Notice>{t('restored', { date: dateLabel(done.restored) })}</Notice>}
        {done && 'notifications' in done && (
          <Notice>
            {done.notifications.length === 0 ? t('sentNobody') : t('sent', { n: done.notifications.filter((n) => n.status === 'SENT').length })}
            {done.notifications.some((n) => n.status === 'FAILED') &&
              ` ${t('failed', { names: done.notifications.filter((n) => n.status === 'FAILED').map((n) => n.coProducerName).join(', ') })}`}
          </Notice>
        )}

        {periodId && offer === null && <Notice>{t('noOffer')}</Notice>}
        {offer && (
          <Card title={t('listTitle')}>
            <p className="comp-hint">{t('listHint')}</p>
            {compositions.length === 0 ? <p className="comp-hint">{t('noBaskets')}</p> : (
              <Table columns={[t('colDate'), t('colBasket'), t('colComposition'), t('colStatus'), t('colAction')]}>
                {compositions.map((c) => {
                  const key = `${c.basket.id}|${c.deliveryDate.id}`
                  return (
                    <tr key={key}>
                      <td>{dateLabel(c.deliveryDate.date)}</td>
                      <td>{c.basket.name}</td>
                      <td>
                        {formatComposition(c.lines, lang)}
                        {excludedOn(c).length > 0 && (
                          <p className="excl-note">{tx('preferNot')}: {formatExcluded(excludedOn(c), (list) => tx('instead', { list }))}</p>
                        )}
                      </td>
                      <td>{status(c)}</td>
                      <td>
                        {!c.delivered && (
                          <div className="comp-actions">
                            <Button variant="secondary" onClick={() => edit(c)}>{t('edit')}</Button>
                            {c.own && <Button variant="secondary" disabled={busy !== ''} onClick={() => setRestoring(c)}>{t('restore')}</Button>}
                            <Button disabled={busy !== ''} onClick={() => publish(c)}>
                              {busy === key ? t('publishing') : c.publishedAt ? t('publishAgain') : t('publish')}
                            </Button>
                          </div>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </Table>
            )}
          </Card>
        )}

        {offer && compositions.length > 0 && (
          <Card title={tx('excludedTitle')}>
            <p className="comp-hint">{tx('excludedHint')}</p>
            {counts.length === 0 ? <p className="comp-hint">{tx('noExcluded')}</p> : (
              <Table numeric={[2]} columns={[tx('colBasket'), tx('colProduct'), tx('colCount')]}>
                {counts.map((n) => (
                  <tr key={`${n.basket.id}|${n.product.id}`}>
                    <td>{n.basket.name}</td>
                    <td>{n.product.name}</td>
                    <td className="comp-num">{n.coProducers}</td>
                  </tr>
                ))}
              </Table>
            )}
          </Card>
        )}

        {offer !== undefined && periodId && (
          <Card title={t('plannedTitle')}>
            <p className="comp-hint">{t('plannedHint')}</p>
            {planned.length === 0 ? <p className="comp-hint">{t('noPlanned')}</p> : productsOnDates(planned)}
          </Card>
        )}

        {offer !== undefined && periodId && (
          <Card title={t('deliveredTitle')}>
            <p className="comp-hint">{t('deliveredHint')}</p>
            {periods.length > 1 && (
              <fieldset className="comp-periods">
                <legend>{t('sumPeriods')}</legend>
                {periods.map((p) => (
                  <label key={p.id}>
                    <input type="checkbox" checked={summed.includes(p.id)}
                      onChange={(e) => setSummed((ids) => (e.target.checked ? [...ids, p.id] : ids.filter((id) => id !== p.id)))} />
                    {periodName(p.start, p.end, lang)}
                  </label>
                ))}
              </fieldset>
            )}
            {delivered.length === 0 ? <p className="comp-hint">{t('noDelivered')}</p> : (
              <>
                <h3 className="comp-subtitle">{t('totalsTitle')}</h3>
                <Table numeric={[1]} columns={[t('product'), t('quantity')]}>
                  {sumByProduct(delivered).map((d) => (
                    <tr key={`${d.productId}|${d.quantity.unit}`}>
                      <td>{d.productName}</td>
                      <td className="comp-num">{formatQuantity(d.quantity, lang)}</td>
                    </tr>
                  ))}
                </Table>
                <h3 className="comp-subtitle">{t('perDateTitle')}</h3>
                {productsOnDates(delivered)}
              </>
            )}
          </Card>
        )}
      </div>

      {restoring && (
        <Modal
          title={t('modalTitle', { basket: restoring.basket.name, date: dateLabel(restoring.deliveryDate.date) })}
          hint={t('restoreHint')}
          closeLabel={t('close')}
          onClose={() => setRestoring(undefined)}
        >
          <div className="comp-foot">
            <span />
            <div className="comp-buttons">
              <Button type="button" variant="secondary" onClick={() => setRestoring(undefined)}>{t('cancel')}</Button>
              <Button type="button" disabled={busy !== ''} onClick={() => restore(restoring)}>{t('restore')}</Button>
            </div>
          </div>
        </Modal>
      )}

      {editing && (
        <Modal
          title={t('modalTitle', { basket: editing.composition.basket.name, date: dateLabel(editing.composition.deliveryDate.date) })}
          hint={t('modalHint')}
          closeLabel={t('close')}
          onClose={() => setEditing(undefined)}
        >
          <form className="comp-form" onSubmit={(e) => { e.preventDefault(); save() }}>
            {editing.lines.map((l, i) => {
              const name = products.find((p) => p.id === l.productId)?.name ?? ''
              return (
                <div className="comp-line" key={i}>
                  <SelectField label={t('product')} value={l.productId} onChange={(e) => setLine(i, { productId: e.target.value })}>
                    <option value="">{t('chooseProduct')}</option>
                    {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </SelectField>
                  <TextField label={t('quantity')} inputMode="decimal" value={l.amount} aria-invalid={amountOf(l.amount) === undefined}
                    onChange={(e) => setLine(i, { amount: e.target.value })} />
                  <span className="comp-unit">{unitLabel(l.productId)}</span>
                  <Button type="button" variant="secondary" aria-label={t('removeLine', { name })}
                    onClick={() => setEditing((e) => e && { ...e, lines: e.lines.filter((_, j) => j !== i) })}>{t('remove')}</Button>
                </div>
              )
            })}
            <div>
              <Button type="button" variant="link" onClick={() => setEditing((e) => e && { ...e, lines: [...e.lines, { productId: '', amount: '' }] })}>{t('addLine')}</Button>
            </div>
            {editingExcluded.length > 0 && (
              <p className="excl-note">{tx('editWarning', { list: formatExcluded(editingExcluded, (list) => tx('instead', { list })) })}</p>
            )}
            {!valid && <p className="ui-field-error">{t('invalidLines')}</p>}
            <div className="comp-foot">
              <span />
              <div className="comp-buttons">
                <Button type="button" variant="secondary" onClick={() => setEditing(undefined)}>{t('cancel')}</Button>
                <Button type="submit" disabled={!valid || busy !== ''}>{busy === 'save' ? t('saving') : t('save')}</Button>
              </div>
            </div>
          </form>
        </Modal>
      )}
    </AppShell>
  )
}
