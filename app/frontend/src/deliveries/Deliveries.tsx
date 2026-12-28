import { useEffect, useState } from 'react'
import { useLanguage, useT } from '../i18n/language.ts'
import LanguageSwitch from '../i18n/LanguageSwitch.tsx'
import { type AMAP, api as periodsApi, periodName, type SubscriptionPeriod, weekday } from '../subscriptionPeriods/api.ts'
import { farmsWith } from '../session/api.ts'
import { useSession } from '../session/SessionContext.ts'
import { AppShell, Badge, Button, Card, Modal, Notice, PageHeader, SelectField, Table, formatDate } from '../ui'
import { ApiError, type Delivery, type DeliveryLine, type DeliveryList, deliveriesApi } from './api.ts'
import { type DeliveryExclusions, exclusionsApi } from '../exclusions/api.ts'
import { formatOwnExclusions } from '../exclusions/format.ts'
import { messages as exclusionMessages } from '../exclusions/messages.ts'
import { type Key, messages } from './messages.ts'
import './deliveries.css'
import '../exclusions/exclusions.css'

// US6 – Delivery Registration: "Como Produtor quero registar as entregas de produtos, podendo alterar as quantidades
// face ao subscrito (alterações positivas e negativas)." Look of the TP1 mockups D06 (list of deliveries) and M10
// (record one delivery); content from the domain model (D9: subscribed and delivered quantity in the SubscriptionLine).
// Not from the mockups (backlog): published basket contents, absences, swaps, compensation text, notifying the
// co-producers. T6: the farm is one of the signed-in person's farms with the DELIVERIES permission.
const lineKey = (l: DeliveryLine) => `${l.subscriptionId}:${l.offerKind}:${l.offerId}`

export default function Deliveries() {
  const { lang } = useLanguage()
  const t = useT(messages)
  const tx = useT(exclusionMessages)
  const me = useSession()
  const params = new URLSearchParams(location.search)
  const farms = farmsWith(me, 'DELIVERIES')
  const [producerId, setProducerId] = useState(() => params.get('producer') ?? (farms.length === 1 ? farms[0].id : ''))
  const [amaps, setAmaps] = useState<AMAP[]>([])
  const [amapId, setAmapId] = useState(() => params.get('amap') ?? '')
  const [periods, setPeriods] = useState<SubscriptionPeriod[]>([])
  const [periodId, setPeriodId] = useState(() => params.get('period') ?? '')
  const [list, setList] = useState<DeliveryList>()
  // US9, AC3: with the delivery, what each co-producer prefers not to receive in their basket and its substitutes.
  const [open, setOpen] = useState<{ delivery: Delivery; values: Record<string, string>; exclusions: DeliveryExclusions['lines'] }>()
  const [saving, setSaving] = useState(false)
  const [savedDate, setSavedDate] = useState<string>()
  // The error is kept as it came and translated when shown, so it follows a change of language.
  const [error, setError] = useState<unknown>()

  const farmName = farms.find((f) => f.id === producerId)?.name ?? ''
  const amapName = amaps.find((a) => a.id === amapId)?.name ?? ''
  const period = periods.find((p) => p.id === periodId)

  // The AMAPs this farm supplies (P6), also those it stopped supplying: their deliveries already subscribed are
  // still recorded (story A2). One is taken directly.
  useEffect(() => {
    let current = true
    if (producerId)
      periodsApi
        .amapsOf(producerId)
        .then((supplies) => {
          if (!current) return
          const supplied = supplies.map((s) => s.amap)
          setAmaps(supplied)
          if (supplied.length === 1) setAmapId((chosen) => chosen || supplied[0].id)
        })
        .catch((e) => current && setError(e))
    return () => {
      current = false
    }
  }, [producerId])

  // Only open periods have subscriptions (US4); the latest one is chosen when none is.
  useEffect(() => {
    let current = true
    if (amapId)
      periodsApi
        .periods(amapId)
        .then((all) => {
          if (!current) return
          const openPeriods = all.filter((p) => p.status === 'OPEN')
          setPeriods(openPeriods)
          if (openPeriods.length > 0)
            setPeriodId((chosen) => (openPeriods.some((p) => p.id === chosen) ? chosen : openPeriods[openPeriods.length - 1].id))
        })
        .catch((e) => current && setError(e))
    return () => {
      current = false
    }
  }, [amapId])

  const reload = (producer = producerId, chosenPeriod = periodId) => {
    if (!producer || !chosenPeriod) return Promise.resolve()
    return deliveriesApi.list(producer, chosenPeriod).then(setList)
  }
  useEffect(() => {
    let current = true
    if (producerId && periodId)
      deliveriesApi
        .list(producerId, periodId)
        .then((l) => current && setList(l))
        .catch((e) => current && setError(e))
    return () => {
      current = false
    }
  }, [producerId, periodId])

  const errorText = (e: unknown) => {
    const key = `err_${e instanceof ApiError ? e.code : 'UNKNOWN'}`
    return key in messages[lang] ? t(key as Key) : t('err_UNKNOWN')
  }
  const dateLabel = (iso: string) => `${weekday(iso, lang)} ${formatDate(iso)}`
  const packaging = (l: DeliveryLine) => {
    if (!l.packaging) return t('basket')
    const { amount, unit } = l.packaging
    const plural = amount !== 1 && ['UNIT', 'DOZEN', 'BUNCH'].includes(unit) ? 'S' : ''
    const k = `unit_${unit}${plural}`
    return `${amount.toLocaleString(lang === 'pt' ? 'pt-PT' : 'en-GB')} ${k in messages[lang] ? t(k as Key) : unit.toLowerCase()}`
  }

  // Report 6.5, O2: a delivery not recorded yet starts with the subscribed quantities; the producer changes only
  // what changed (a recorded one starts with what was recorded, to correct it).
  const openDelivery = (dateId: string) => {
    setSavedDate(undefined)
    setError(undefined)
    Promise.all([deliveriesApi.get(producerId, periodId, dateId), exclusionsApi.ofDelivery(producerId, periodId, dateId).catch(() => ({ lines: [] }))]) // US9 is extra: never blocks a delivery
      .then(([delivery, excluded]) =>
        setOpen({
          delivery,
          exclusions: excluded.lines,
          values: Object.fromEntries(delivery.lines.map((l) => [lineKey(l), String(l.deliveredQuantity ?? l.subscribedQuantity)])),
        }),
      )
      .catch(setError)
  }
  const excludedOf = (l: DeliveryLine) =>
    open?.exclusions.find((e) => e.subscriptionId === l.subscriptionId && e.basketId === l.offerId)?.excluded ?? []
  const quantityOf = (value: string) => (/^\d+$/.test(value.trim()) ? Number(value.trim()) : undefined)
  const setValue = (key: string, value: string) => setOpen((o) => o && { ...o, values: { ...o.values, [key]: value } })
  const step = (key: string, by: number) => {
    const q = quantityOf(open?.values[key] ?? '') ?? 0
    setValue(key, String(Math.max(0, q + by)))
  }
  const allValid = !!open && open.delivery.lines.every((l) => quantityOf(open.values[lineKey(l)]) !== undefined)

  const save = () => {
    if (!open || !allValid) return
    const d = open.delivery
    setSaving(true)
    setError(undefined)
    deliveriesApi
      .record(producerId, periodId, d.deliveryDate.id, d.lines.map((l) => ({
        subscriptionId: l.subscriptionId, offerKind: l.offerKind, offerId: l.offerId, deliveredQuantity: quantityOf(open.values[lineKey(l)])!,
      })))
      .then(() => {
        setOpen(undefined)
        setSavedDate(d.deliveryDate.date)
        return reload()
      })
      .catch(setError)
      .finally(() => setSaving(false))
  }

  const subscribedTotal = open?.delivery.lines.reduce((sum, l) => sum + l.subscribedQuantity, 0) ?? 0
  const deliveredTotal = open?.delivery.lines.reduce((sum, l) => sum + (quantityOf(open.values[lineKey(l)]) ?? 0), 0) ?? 0

  return (
    <AppShell role="producer" active="deliveries" user={{ name: farmName || t('kicker'), detail: amapName || '—' }}>
      <PageHeader eyebrow={`${t('kicker')}${farmName ? ` · ${farmName}` : ''}`} title={t('title')} actions={<LanguageSwitch />} />

      {error !== undefined && (
        <div className="deliv-toast">
          <Notice tone="error">
            <span>{errorText(error)}</span>
            <Button variant="link" aria-label={t('closeMessage')} onClick={() => setError(undefined)}>
              ×
            </Button>
          </Notice>
        </div>
      )}

      <div className="deliv-stack">
        <Card>
          <div className="deliv-pick">
            {farms.length > 1 && (
              <SelectField label={t('farm')} value={producerId} onChange={(e) => { setProducerId(e.target.value); setAmaps([]); setAmapId(''); setPeriods([]); setPeriodId('') }}>
                <option value="">{t('chooseFarm')}</option>
                {farms.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
              </SelectField>
            )}
            {amaps.length > 1 && (
              <SelectField label={t('amap')} value={amapId} onChange={(e) => { setAmapId(e.target.value); setPeriods([]); setPeriodId('') }}>
                <option value="">{t('chooseAmap')}</option>
                {amaps.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </SelectField>
            )}
            <SelectField label={t('period')} value={periodId} disabled={!amapId || periods.length === 0} onChange={(e) => setPeriodId(e.target.value)}>
              <option value="">{t('choosePeriod')}</option>
              {periods.map((p) => <option key={p.id} value={p.id}>{periodName(p.start, p.end, lang)}</option>)}
            </SelectField>
          </div>
          {(!producerId || !amapId) && <p className="deliv-hint">{t('chooseFirst')}</p>}
          {amapId && periods.length === 0 && <p className="deliv-hint">{t('noOpenPeriods')}</p>}
        </Card>

        {savedDate && <Notice>{t('saved', { date: dateLabel(savedDate) })}</Notice>}

        {period && list?.periodId === periodId && (
          <Card title={t('listTitle')}>
            <p className="deliv-hint">{t('listHint')}</p>
            {list.deliveries.length === 0 ? (
              <p className="deliv-hint">{t('noDeliveries')}</p>
            ) : (
              <Table numeric={[1, 2, 3]} columns={[t('colDate'), t('colCoProducers'), t('colSubscribed'), t('colDelivered'), t('colChanges'), t('colStatus'), t('colAction')]}>
                {list.deliveries.map((d) => (
                  <tr key={d.deliveryDate.id}>
                    <td>{dateLabel(d.deliveryDate.date)}</td>
                    <td className="deliv-num">{d.coProducers}</td>
                    <td className="deliv-num">{d.subscribed}</td>
                    <td className="deliv-num">{d.delivered ?? '—'}</td>
                    <td>{d.recorded && d.changedLines > 0 ? t('changes', { n: d.changedLines }) : '—'}</td>
                    <td>{d.recorded ? <Badge tone="success">{t('recorded')}</Badge> : <Badge>{t('notRecorded')}</Badge>}</td>
                    <td>
                      {d.recordable === false ? (
                        <span className="deliv-hint">{t('notYet')}</span>
                      ) : (
                        <Button variant={d.recorded ? 'secondary' : 'primary'} onClick={() => openDelivery(d.deliveryDate.id)}>
                          {d.recorded ? t('correct') : t('record')}
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </Table>
            )}
          </Card>
        )}
      </div>

      {open && (
        <Modal
          title={t('modalTitle', { date: dateLabel(open.delivery.deliveryDate.date) })}
          hint={[farmName, amapName].filter(Boolean).join(' · ')}
          closeLabel={t('close')}
          onClose={() => setOpen(undefined)}
        >
          <form className="deliv-form" onSubmit={(e) => { e.preventDefault(); save() }}>
            <p className="deliv-hint">{open.delivery.recorded ? t('listHint') : t('prefilled')}</p>
            <Table numeric={[1]} columns={[t('colWho'), t('colSubscribed'), t('colDelivered')]}>
              {open.delivery.lines.map((l) => {
                const key = lineKey(l)
                const q = quantityOf(open.values[key])
                const diff = q === undefined ? 0 : q - l.subscribedQuantity
                return (
                  <tr key={key}>
                    <td>
                      <div className="deliv-who">
                        <strong>{l.coProducer.name}</strong>
                        <span className="deliv-pack">{l.name} · {packaging(l)}</span>
                        {l.offerKind === 'composite' && excludedOf(l).length > 0 && (
                          <span className="excl-note">{tx('preferNot')}: {formatOwnExclusions(excludedOf(l), (list) => tx('instead', { list }))}</span>
                        )}
                      </div>
                    </td>
                    <td className="deliv-num">{l.subscribedQuantity}</td>
                    <td>
                      <div className="deliv-qty">
                        <div className="deliv-stepper">
                        <Button type="button" variant="secondary" aria-label={t('less')} disabled={(q ?? 0) <= 0} onClick={() => step(key, -1)}>−</Button>
                        <input
                          className={`ui-input deliv-input ${q === undefined ? 'is-invalid' : ''}`}
                          inputMode="numeric"
                          aria-label={t('deliveredOf', { item: l.name, name: l.coProducer.name })}
                          aria-invalid={q === undefined}
                          value={open.values[key]}
                          onChange={(e) => setValue(key, e.target.value)}
                        />
                        <Button type="button" variant="secondary" aria-label={t('more')} onClick={() => step(key, 1)}>+</Button>
                        </div>
                        {q === 0 && <Badge tone="warning">{t('missing')}</Badge>}
                        {q !== undefined && q > 0 && diff !== 0 && (
                          <Badge tone="warning">{t('diff', { n: diff > 0 ? `+${diff}` : String(diff) })}</Badge>
                        )}
                      </div>
                    </td>
                  </tr>
                )
              })}
            </Table>
            {!allValid && <p className="ui-field-error">{t('invalidQuantity')}</p>}
            <Notice>{t('riskNote')}</Notice>
            <div className="deliv-actions">
              <span className="deliv-hint">{t('summary', { subscribed: subscribedTotal, delivered: deliveredTotal })}</span>
              <div className="deliv-buttons">
                <Button type="button" variant="secondary" onClick={() => setOpen(undefined)}>{t('cancel')}</Button>
                <Button type="submit" disabled={!allValid || saving}>{saving ? t('saving') : t('save')}</Button>
              </div>
            </div>
          </form>
        </Modal>
      )}
    </AppShell>
  )
}
