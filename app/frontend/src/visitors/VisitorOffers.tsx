import { type ReactNode, useEffect, useState } from 'react'
import { type Lang, locale, useLanguage, useT } from '../i18n/language.ts'
import LanguageSwitch from '../i18n/LanguageSwitch.tsx'
import { ApiError } from '../shared/apiError.ts'
import { messages as unitMessages } from '../subscriptions/messages.ts'
import { Badge, Button, Card, formatDate, formatMoney, Notice, PageHeader, SelectField, Table } from '../ui'
import { type PublicAmap, type PublicAmapOffer, type PublicItem, visitorApi } from './api.ts'
import { amapLink, joinLink, listLink, visitorPage } from './links.ts'
import { type Key, messages } from './messages.ts'
import { isRegion, REGIONS, regionName } from './regions.ts'
import './visitors.css'

// US10: "Como visitante quero poder ver a oferta dos produtores nas AMAP activas na minha região."
// The public page, before sign-in (look: mockups D01 and D02; content: the acceptance criteria). /amaps lists the
// active AMAPs, of a region when one is chosen (AC1, AC2); /amaps/<id> shows one AMAP's producers and their offer in
// the open period (AC3), with "Quero aderir" (AC7). Nothing here needs, shows or stores personal data (AC4).
export default function VisitorOffers() {
  const page = visitorPage(window.location.pathname, window.location.search)
  return (
    <Frame>
      {page.kind === 'list' ? <AmapList region={page.region} /> : <AmapPage id={page.id} />}
    </Frame>
  )
}

function Frame(props: { children: ReactNode }) {
  const t = useT(messages)
  return (
    <div className="visitor">
      <header className="visitor-bar">
        <a className="visitor-brand" href={listLink()}>
          <img src="/logo.png" alt="" width={40} height={40} />
          FAIR-AMAP
        </a>
        <div className="visitor-bar-actions">
          <LanguageSwitch />
          <Button variant="secondary" onClick={() => window.location.assign('/')}>{t('signIn')}</Button>
        </div>
      </header>
      <main className="visitor-main">{props.children}</main>
    </div>
  )
}

function useErrorText() {
  const { lang } = useLanguage()
  const t = useT(messages)
  return (e: unknown) => {
    const key = `err_${e instanceof ApiError ? e.code : 'UNKNOWN'}`
    return key in messages[lang] ? t(key as Key) : t('err_UNKNOWN')
  }
}

// AC1, AC2: the active AMAPs, of the chosen region.
function AmapList(props: { region: (typeof REGIONS)[number] | undefined }) {
  const { lang } = useLanguage()
  const t = useT(messages)
  const errorText = useErrorText()
  const [amaps, setAmaps] = useState<PublicAmap[]>()
  const [error, setError] = useState<unknown>()
  useEffect(() => {
    visitorApi.amaps(props.region).then(setAmaps, setError)
  }, [props.region])

  return (
    <>
      <PageHeader eyebrow={t('kicker')} title={t('title')} />
      <p className="visitor-hint">{t('intro')}</p>
      <div className="visitor-filter">
        <SelectField label={t('region')} value={props.region ?? ''}
          onChange={(e) => window.location.assign(listLink(isRegion(e.target.value) ? e.target.value : undefined))}>
          <option value="">{t('allRegions')}</option>
          {REGIONS.map((r) => <option key={r} value={r}>{regionName(r, lang)}</option>)}
        </SelectField>
      </div>
      {error !== undefined && <Notice tone="error">{errorText(error)}</Notice>}
      {amaps === undefined && error === undefined && <p className="visitor-hint">{t('loading')}</p>}
      {amaps?.length === 0 && <Notice>{t(props.region ? 'noAmaps' : 'noAmapsAnywhere')}</Notice>}
      {amaps && amaps.length > 0 && (
        <div className="visitor-grid">
          {amaps.map((a) => (
            <Card key={a.id} title={a.name} aside={a.region && <Badge>{regionName(a.region, lang)}</Badge>}>
              <p className="visitor-meta">{t('periodFromTo', { start: formatDate(a.period.start), end: formatDate(a.period.end) })}</p>
              {a.period.subscriptionDeadline && <p className="visitor-meta">{t('deadline', { date: formatDate(a.period.subscriptionDeadline) })}</p>}
              <p className="visitor-meta">
                <strong>{t('producers')}:</strong> {a.producers.length > 0 ? a.producers.map((p) => p.name).join(', ') : t('noProducers')}
              </p>
              <Button onClick={() => window.location.assign(amapLink(a.id))}>{t('seeAmap')}</Button>
            </Card>
          ))}
        </div>
      )}
    </>
  )
}

// AC3, AC7: one active AMAP, its producers and what each offers in the open period.
function AmapPage(props: { id: string }) {
  const { lang } = useLanguage()
  const t = useT(messages)
  const errorText = useErrorText()
  const [amap, setAmap] = useState<PublicAmapOffer>()
  const [error, setError] = useState<unknown>()
  useEffect(() => {
    visitorApi.amap(props.id).then(setAmap, setError)
  }, [props.id])

  const back = <Button variant="link" onClick={() => window.location.assign(listLink(amap?.region ?? undefined))}>← {t('back')}</Button>
  if (error !== undefined) return <>{back}<Notice tone="error">{errorText(error)}</Notice></>
  if (!amap) return <p className="visitor-hint">{t('loading')}</p>

  const { period } = amap
  return (
    <>
      <div>{back}</div>
      <PageHeader eyebrow={amap.region ? `AMAP · ${regionName(amap.region, lang)}` : 'AMAP'} title={amap.name} />
      <Card highlight>
        <div className="visitor-join">
          <div>
            <strong>{t('periodFromTo', { start: formatDate(period.start), end: formatDate(period.end) })}</strong>
            {period.subscriptionDeadline && (
              <p className="visitor-meta">
                {t(period.subscriptionsOpen ? 'deadline' : 'closed', { date: formatDate(period.subscriptionDeadline) })}
              </p>
            )}
            <p className="visitor-meta">{t('joinHint')}</p>
          </div>
          <Button onClick={() => window.location.assign(joinLink(amap.id))}>{t('join')}</Button>
        </div>
      </Card>
      <Card title={t('deliveries')}>
        <ul className="visitor-dates">
          {period.deliveryDates.map((d) => <li key={d}><Badge>{weekdayDate(d, lang)}</Badge></li>)}
        </ul>
      </Card>
      <h2>{t(period.subscriptionsOpen ? 'offerTitle' : 'offerTitleClosed')}</h2>
      {amap.producers.length === 0 && <Notice>{t('noProducers')}</Notice>}
      {amap.producers.map((p) => (
        <Card key={p.id}>
          <div className="ui-card-title">
            <div className="visitor-farm">
              {p.photoUrl && <img src={p.photoUrl} alt="" loading="lazy" />}
              <h3>{p.name}</h3>
            </div>
          </div>
          {p.items.length === 0 ? <p className="visitor-hint">{t('noOffer')}</p> : (
            <Table columns={[t('colItem'), t('colDates'), t('colPrice')]} numeric={[2]}>
              {p.items.map((i) => (
                <tr key={`${i.offerKind}-${i.offerId}`}>
                  <td>
                    <div className="visitor-item">
                      <img src={i.photoUrl} alt="" loading="lazy" />
                      <div><strong>{i.name}</strong> · {packaging(i, lang)}<small>{i.description}</small></div>
                    </div>
                  </td>
                  <td>{i.deliveryDates.length === period.deliveryDates.length ? t('allDates') : i.deliveryDates.map(formatDate).join(', ')}</td>
                  <td className="visitor-price">{formatMoney(i.referencePrice.cents)}</td>
                </tr>
              ))}
            </Table>
          )}
        </Card>
      ))}
    </>
  )
}

// "ter., 12/01/2027": the weekday in the reader's language, the date dd/mm/yyyy (NFR-14).
function weekdayDate(iso: string, lang: Lang) {
  const weekday = new Date(`${iso}T12:00:00Z`).toLocaleDateString(locale(lang), { weekday: 'short', timeZone: 'UTC' })
  return `${weekday} ${formatDate(iso)}`
}

// A simple offer's content in the reader's language ("2 kg", "1 dúzia"), with the unit names of the US4 screen.
function packaging(item: PublicItem, lang: Lang) {
  const units = unitMessages[lang] as Record<string, string>
  if (!item.packaging) return units.basket
  const { amount, unit } = item.packaging
  const plural = amount !== 1 && ['UNIT', 'DOZEN', 'BUNCH'].includes(unit) ? 'S' : ''
  return `${amount.toLocaleString(locale(lang))} ${units[`unit_${unit}${plural}`] ?? unit.toLowerCase()}`
}
