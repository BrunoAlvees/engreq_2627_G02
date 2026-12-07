import { type FormEvent, useCallback, useEffect, useState } from 'react'
import { useLanguage, useT } from '../i18n/language.ts'
import AppShell from '../layout/AppShell.tsx'
import {
  type AMAP,
  api,
  ApiError,
  type PeriodOpening,
  periodName,
  showDate,
  type SubscriptionPeriod,
  weekday,
} from './api.ts'
import { type Key, messages } from './messages.ts'
import './subscriptionPeriods.css'

// US2: the AMAP Manager defines a subscription period, its delivery dates, and opens it (producers are notified).
// Layout and look follow the TP1 mockup D14 ("Ciclos, regras e documentos"); texts in PT and EN (NFR-13).
// The AMAP is chosen in the sidebar only until authentication exists (task T6).
export default function SubscriptionPeriods() {
  const { lang } = useLanguage()
  const t = useT(messages)
  const [amaps, setAmaps] = useState<AMAP[]>([])
  // ?amap=<id> opens an AMAP directly (until authentication exists, task T6).
  const [amapId, setAmapId] = useState(() => new URLSearchParams(location.search).get('amap') ?? '')
  const [periods, setPeriods] = useState<SubscriptionPeriod[]>([])
  const [selectedId, setSelectedId] = useState('')
  const [creating, setCreating] = useState(false)
  const [opening, setOpening] = useState<PeriodOpening>()
  // The error is kept as it came and translated when shown, so it follows a change of language.
  const [error, setError] = useState<unknown>()

  const load = useCallback(async () => {
    setAmaps(await api.amaps())
    setPeriods(amapId ? await api.periods(amapId) : [])
  }, [amapId])

  useEffect(() => {
    load().catch(setError)
  }, [load])

  const run = async (action: () => Promise<void>) => {
    try {
      setError(undefined)
      await action()
      await load()
    } catch (e) {
      setError(e)
    }
  }

  const errorText = (e: unknown) => {
    const key = `err_${e instanceof ApiError ? e.code : 'UNKNOWN'}`
    return key in messages[lang] ? t(key as Key) : t('err_UNKNOWN')
  }

  const field = (form: HTMLFormElement, name: string) => (form.elements.namedItem(name) as HTMLInputElement).value
  const selected = periods.find((p) => p.id === selectedId)
  const amapName = amaps.find((a) => a.id === amapId)?.name ?? ''

  const chooseAmap = (id: string) => {
    setAmapId(id)
    setSelectedId('')
    setOpening(undefined)
    setCreating(false)
  }
  const onAmap = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = e.currentTarget
    void run(async () => {
      const amap = await api.createAmap(field(form, 'name'))
      chooseAmap(amap.id)
      form.reset()
    })
  }
  const onPeriod = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = e.currentTarget
    void run(async () => {
      const period = await api.createPeriod(amapId, field(form, 'start'), field(form, 'end'))
      setSelectedId(period.id)
      setOpening(undefined)
      setCreating(false)
    })
  }
  const onDate = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = e.currentTarget
    void run(async () => {
      await api.addDate(selectedId, field(form, 'date'))
      form.reset()
    })
  }
  const onOpen = () =>
    run(async () => {
      if (!confirm(t('confirmOpen'))) return
      setOpening(await api.open(selectedId))
    })

  const statusText = (p: SubscriptionPeriod) => (p.status === 'DRAFT' ? t('draft') : t('open'))
  const status = (p: SubscriptionPeriod) => (
    <span className={`pill ${p.status === 'DRAFT' ? 'amber' : 'green'}`}>{statusText(p)}</span>
  )
  const deliveries = (n: number) => (n === 1 ? t('deliveriesOne') : t('deliveriesMany', { n }))

  const amapPicker = (
    <div className="amap-picker">
      <label htmlFor="amap">{t('amap')}</label>
      <select id="amap" value={amapId} onChange={(e) => chooseAmap(e.target.value)}>
        <option value="">{t('chooseAmap')}</option>
        {amaps.map((a) => (
          <option key={a.id} value={a.id}>
            {a.name}
          </option>
        ))}
      </select>
      <form onSubmit={onAmap}>
        <input name="name" placeholder={t('newAmap')} aria-label={t('newAmapLabel')} required />
        <button aria-label={t('addAmap')}>+</button>
      </form>
      <p>{t('temporary')}</p>
    </div>
  )

  return (
    <AppShell menu={[{ label: t('menu'), active: true }]} footer={amapPicker}>
      <div className="periods">
        <header className="page-head">
          <div>
            <p className="kicker">
              {t('kicker')}
              {amapName ? ` · ${amapName}` : ''}
            </p>
            <h1>{t('title')}</h1>
          </div>
          {amapId && !creating && (
            <button className="btn primary" onClick={() => setCreating(true)}>
              {t('newPeriod')}
            </button>
          )}
        </header>

        {error !== undefined && (
          <div className="toast" role="alert">
            <span>{errorText(error)}</span>
            <button aria-label={t('closeMessage')} onClick={() => setError(undefined)}>
              ×
            </button>
          </div>
        )}

        {!amapId && (
          <section className="card empty">
            <h2>{t('chooseAmapTitle')}</h2>
            <p>{t('chooseAmapText')}</p>
          </section>
        )}

        {amapId && creating && (
          <section className="card">
            <h2>{t('newPeriodTitle')}</h2>
            <p className="hint">{t('newPeriodHint')}</p>
            <form className="form-row" onSubmit={onPeriod}>
              <label>
                <span>{t('start')}</span>
                <input type="date" name="start" aria-label={t('start')} required />
              </label>
              <label>
                <span>{t('end')}</span>
                <input type="date" name="end" aria-label={t('end')} required />
              </label>
              <button className="btn primary">{t('create')}</button>
              <button type="button" className="btn ghost" onClick={() => setCreating(false)}>
                {t('cancel')}
              </button>
            </form>
          </section>
        )}

        {amapId && (
          <section className="card">
            <h2>{t('periods')}</h2>
            {periods.length === 0 ? (
              <p className="hint">{t('noPeriods')}</p>
            ) : (
              <ul className="period-list">
                {periods.map((p) => (
                  <li key={p.id} className={p.id === selectedId ? 'selected' : undefined}>
                    <button
                      className="period-row"
                      aria-label={t('rowLabel', {
                        name: periodName(p.start, p.end, lang),
                        status: statusText(p),
                        n: p.deliveryDates.length,
                      })}
                      aria-expanded={p.id === selectedId}
                      onClick={() => {
                        setSelectedId(p.id === selectedId ? '' : p.id)
                        setOpening(undefined)
                      }}
                    >
                      <span>
                        <strong>{periodName(p.start, p.end, lang)}</strong>
                        <span className="muted">
                          {' '}
                          · {deliveries(p.deliveryDates.length)} · {t('endsOn', { date: showDate(p.end) })}
                        </span>
                      </span>
                      {status(p)}
                    </button>
                    {p.id === selectedId && (
                      <dl className="facts">
                        <div>
                          <dt>{t('start')}</dt>
                          <dd>{showDate(p.start)}</dd>
                        </div>
                        <div>
                          <dt>{t('end')}</dt>
                          <dd>{showDate(p.end)}</dd>
                        </div>
                        <div>
                          <dt>{t('firstDelivery')}</dt>
                          <dd>{p.deliveryDates[0] ? showDate(p.deliveryDates[0].date) : '—'}</dd>
                        </div>
                        <div>
                          <dt>{t('deliveries')}</dt>
                          <dd>{p.deliveryDates.length}</dd>
                        </div>
                      </dl>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        {selected && (
          <section className="card">
            <div className="card-head">
              <h2>{t('deliveryDates')}</h2>
              {status(selected)}
            </div>
            <p className="hint">
              {selected.status === 'DRAFT'
                ? t('between', { start: showDate(selected.start), end: showDate(selected.end) })
                : t('locked')}
            </p>

            {selected.deliveryDates.length === 0 ? (
              <p className="hint">{t('noDates')}</p>
            ) : (
              <ul className="dates">
                {selected.deliveryDates.map((d) => (
                  <li key={d.id}>
                    <span className="day">{weekday(d.date, lang)}</span>
                    <span className="date">{showDate(d.date)}</span>
                    {selected.status === 'DRAFT' && (
                      <button
                        className="remove"
                        aria-label={t('remove', { date: showDate(d.date) })}
                        title={t('remove', { date: showDate(d.date) })}
                        onClick={() => run(() => api.removeDate(selected.id, d.id))}
                      >
                        ×
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}

            {selected.status === 'DRAFT' && (
              <>
                <form className="form-row" onSubmit={onDate}>
                  <label>
                    <span>{t('deliveryDate')}</span>
                    <input
                      type="date"
                      name="date"
                      aria-label={t('deliveryDate')}
                      min={selected.start}
                      max={selected.end}
                      required
                    />
                  </label>
                  <button className="btn outline">{t('addDate')}</button>
                </form>
                <div className="open-bar">
                  <div>
                    <strong>{t('ready')}</strong> <span className="muted">{t('readyText', { amap: amapName })}</span>
                  </div>
                  <button className="btn primary" onClick={onOpen} disabled={selected.deliveryDates.length === 0}>
                    {t('openButton')}
                  </button>
                </div>
                {selected.deliveryDates.length === 0 && <p className="hint">{t('addOneFirst')}</p>}
              </>
            )}

            {opening && opening.period.id === selected.id && (
              <div className="banner success" role="status">
                <strong>{t('opened')}</strong>{' '}
                {opening.notifications.length === 0
                  ? t('noProducers')
                  : t('notified', {
                      sent: opening.notifications.filter((n) => n.status === 'SENT').length,
                      total: opening.notifications.length,
                    })}
                {opening.notifications.some((n) => n.status === 'FAILED') && (
                  <ul>
                    {opening.notifications
                      .filter((n) => n.status === 'FAILED')
                      .map((n) => (
                        <li key={n.producerId}>{t('failed', { id: n.producerId })}</li>
                      ))}
                  </ul>
                )}
              </div>
            )}
          </section>
        )}
      </div>
    </AppShell>
  )
}
