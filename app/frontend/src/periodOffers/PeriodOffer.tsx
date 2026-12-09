import { useEffect, useState } from 'react'
import { useLanguage, useT } from '../i18n/language.ts'
import LanguageSwitch from '../i18n/LanguageSwitch.tsx'
import { api as catalogueApi, type Catalogue, type Producer } from '../catalogue/api.ts'
import { type AMAP, api as periodsApi, periodName, type SubscriptionPeriod, weekday } from '../subscriptionPeriods/api.ts'
import { AppShell, Badge, Button, Card, Notice, PageHeader, SelectField, Table, TextField, formatDate, formatMoney } from '../ui'
import { api, ApiError, type PeriodOffer as Offer } from './api.ts'
import { type Key, messages } from './messages.ts'
import './periodOffer.css'
import { farmsWith } from '../session/api.ts'
import { useSession } from '../session/SessionContext.ts'

// What the producer ticks: for each catalogue item ("simple:<id>" or "composite:<id>"), the delivery dates.
type Selection = Record<string, string[]>
// Payment options being edited: instalments stay text while typing.
interface OptionRow {
  method: string
  instalments: string
}

const keyOf = (kind: string, id: string) => `${kind}:${id}`
const emptyCatalogue: Catalogue = { products: [], simple: [], composite: [] }

// US3: the producer creates its offer in a subscription period that the AMAP management opened (US2):
// which catalogue items (US1) on which delivery dates, and how the co-producer can pay (in full or in instalments).
// Built with the base components in src/ui; look of the TP1 mockups D06 and D05. Texts in PT and EN (NFR-13).
// T6: the producer is one of the signed-in person's farms (OFFER permission); the AMAPs are the ones it supplies.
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
  const [options, setOptions] = useState<OptionRow[]>([{ method: '', instalments: '1' }])
  const [saved, setSaved] = useState(false)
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
        .then((list) => setAmaps(list.filter((s) => s.active).map((s) => s.amap)))
        .catch(setError)
  }, [producerId])

  useEffect(() => {
    setPeriods([])
    if (amapId) periodsApi.periods(amapId).then(setPeriods).catch(setError)
  }, [amapId])

  useEffect(() => {
    setCatalogue(emptyCatalogue)
    if (producerId) catalogueApi.catalogue(producerId).then(setCatalogue).catch(setError)
  }, [producerId])

  // Show the producer's existing offer in this period (if any), ready to change.
  useEffect(() => {
    setOffer(undefined)
    setSelection({})
    setOptions([{ method: '', instalments: '1' }])
    if (!producerId || !periodId) return
    api
      .list(producerId, periodId)
      .then(([existing]) => {
        if (!existing) return
        setOffer(existing)
        setSelection(Object.fromEntries(existing.lines.map((l) => [keyOf(l.offerKind, l.offerId), l.deliveryDateIds])))
        setOptions(existing.paymentOptions.map((o) => ({ method: o.method, instalments: String(o.instalments) })))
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
  const setOption = (i: number, change: Partial<OptionRow>) => {
    setSaved(false)
    setOptions((current) => current.map((o, j) => (j === i ? { ...o, ...change } : o)))
  }

  const onSave = async () => {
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
        paymentOptions: options.map((o) => ({ method: o.method, instalments: Number(o.instalments) })),
      }
      setOffer(offer ? await api.update(producerId, offer.id, input) : await api.create(producerId, periodId, input))
      setSaved(true)
    } catch (e) {
      setSaved(false)
      setError(e)
    }
  }

  const items = [
    ...catalogue.simple.map((o) => ({
      key: keyOf('simple', o.id),
      name: `${o.product?.name ?? '?'} · ${o.packaging.amount} ${o.packaging.unit}`,
      price: o.referencePrice.cents,
      kind: 'simple' as const,
    })),
    ...catalogue.composite.map((b) => ({ key: keyOf('composite', b.id), name: b.name, price: b.referencePrice.cents, kind: 'basket' as const })),
  ]
  const dates = period?.deliveryDates ?? []
  const dateIds = dates.map((d) => d.id)
  const instalmentsText = (n: number) => (n === 1 ? t('inFull') : t('nInstalments', { n }))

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
        <div className="offer-inline">
          <SelectField label={t('chooseProducer')} value={producerId} onChange={(e) => setProducerId(e.target.value)}>
            <option value="">{t('chooseProducerPlaceholder')}</option>
            {producers.map((p) => (<option key={p.id} value={p.id}>{p.name}</option>))}
          </SelectField>
          <SelectField label={t('chooseAmap')} value={amapId} onChange={(e) => { setAmapId(e.target.value); setPeriodId('') }}>
            <option value="">{t('chooseAmapPlaceholder')}</option>
            {amaps.map((a) => (<option key={a.id} value={a.id}>{a.name}</option>))}
          </SelectField>
          <SelectField label={t('choosePeriod')} value={periodId} onChange={(e) => setPeriodId(e.target.value)} disabled={!amapId}>
            <option value="">{t('choosePeriodPlaceholder')}</option>
            {openPeriods.map((p) => (<option key={p.id} value={p.id}>{periodName(p.start, p.end, lang)}</option>))}
          </SelectField>
        </div>
        {amapId && openPeriods.length === 0 && <Notice>{t('noOpenPeriods')}</Notice>}
      </Card>

      {!producerId || !period ? (
        <Card><p className="offer-hint">{t('chooseFirst')}</p></Card>
      ) : (
        <>
          {offer && !saved && <Notice>{t('existing')}</Notice>}
          {saved && <Notice>{t('saved')}</Notice>}

          <Card title={t('itemsTitle')} aside={offer && <Badge tone="success">{t('yourOffer')}</Badge>}>
            <p className="offer-hint">{t('hint')}</p>
            {items.length === 0 ? (
              <p className="offer-hint">{t('emptyCatalogue')}</p>
            ) : (
              <Table
                columns={[
                  t('colItem'),
                  t('colPrice'),
                  ...dates.map((d) => `${weekday(d.date, lang)} ${formatDate(d.date).slice(0, 5)}`),
                  t('selectAll'),
                ]}
              >
                {items.map((item) => (
                  <tr key={item.key}>
                    <td>
                      {item.name} <Badge tone="neutral">{t(item.kind)}</Badge>
                    </td>
                    <td>{formatMoney(item.price)}</td>
                    {dates.map((d) => (
                      <td key={d.id} className="offer-cell">
                        <input
                          type="checkbox"
                          checked={(selection[item.key] ?? []).includes(d.id)}
                          onChange={() => toggle(item.key, d.id)}
                          aria-label={t('dateBox', { item: item.name, date: formatDate(d.date) })}
                        />
                      </td>
                    ))}
                    <td className="offer-cell">
                      <input
                        type="checkbox"
                        checked={dateIds.length > 0 && (selection[item.key] ?? []).length === dateIds.length}
                        onChange={() => toggleAll(item.key, dateIds)}
                        aria-label={`${t('selectAll')}: ${item.name}`}
                      />
                    </td>
                  </tr>
                ))}
              </Table>
            )}
          </Card>

          <Card title={t('paymentTitle')}>
            <p className="offer-hint">{t('paymentHint')}</p>
            {options.map((o, i) => (
              <div className="offer-option" key={i}>
                <TextField
                  label={t('method')}
                  value={o.method}
                  placeholder={t('methodPlaceholder')}
                  onChange={(e) => setOption(i, { method: e.target.value })}
                />
                <TextField
                  label={t('instalments')}
                  type="number"
                  min={1}
                  step={1}
                  value={o.instalments}
                  onChange={(e) => setOption(i, { instalments: e.target.value })}
                />
                <span className="offer-instalments">{Number.isInteger(Number(o.instalments)) && Number(o.instalments) >= 1 ? instalmentsText(Number(o.instalments)) : ''}</span>
                <Button
                  variant="link"
                  disabled={options.length === 1}
                  onClick={() => { setSaved(false); setOptions((cur) => cur.filter((_, j) => j !== i)) }}
                >
                  {t('removeOption')}
                </Button>
              </div>
            ))}
            <Button variant="secondary" onClick={() => { setSaved(false); setOptions((cur) => [...cur, { method: '', instalments: '1' }]) }}>
              {t('addOption')}
            </Button>
          </Card>

          <div className="offer-save">
            <Button onClick={() => void onSave()}>{offer ? t('saveChanges') : t('save')}</Button>
          </div>
        </>
      )}
    </AppShell>
  )
}
