import { type FormEvent, useCallback, useEffect, useState } from 'react'
import { useLanguage, useT } from '../i18n/language.ts'
import LanguageSwitch from '../i18n/LanguageSwitch.tsx'
import { AppShell, Badge, Button, Card, Notice, PageHeader, SelectField, Table, TextField, formatDate } from '../ui'
import AmapProducers from './AmapProducers.tsx'
import { type AMAP, type AmapSupplier, api, ApiError, type PeriodOpening, periodName, type SubscriptionPeriod, weekday } from './api.ts'
import { type Key, messages } from './messages.ts'
import './subscriptionPeriods.css'
import { useSession } from '../session/SessionContext.ts'

// US2: the AMAP Manager defines a subscription period, its delivery dates, and opens it (producers are notified).
// Built with the base components in src/ui; look of the TP1 mockups D14 (cycles) and D07 (calendar).
// Texts in Portuguese and English (TP1 NFR-13). T6: only the AMAPs the signed-in person manages (FAIR sees all).
export default function SubscriptionPeriods() {
  const { lang } = useLanguage()
  const t = useT(messages)
  const me = useSession()
  const [allAmaps, setAmaps] = useState<AMAP[]>([])
  const amaps = me.fairAdministrator ? allAmaps : allAmaps.filter((a) => me.managedAmaps.some((m) => m.id === a.id))
  const manages = (id: string) => me.managedAmaps.some((m) => m.id === id)
  // ?amap=<id> opens an AMAP directly; a manager of one AMAP goes straight to it.
  const [amapId, setAmapId] = useState(
    () => new URLSearchParams(location.search).get('amap') ?? (me.managedAmaps.length === 1 ? me.managedAmaps[0].id : ''),
  )
  const [periods, setPeriods] = useState<SubscriptionPeriod[]>([])
  const [selectedId, setSelectedId] = useState('')
  const [creating, setCreating] = useState(false)
  const [opening, setOpening] = useState<PeriodOpening>()
  const [editing, setEditing] = useState(false)
  // False until producers can be notified (US2 step 5b): opening is then disabled (code review D1).
  const [notificationsReady, setNotificationsReady] = useState(true)
  // The error is kept as it came and translated when shown, so it follows a change of language.
  const [error, setError] = useState<unknown>()
  // Producers of the chosen AMAP (P6, finding F1): the opening warns when none is active.
  const [suppliers, setSuppliers] = useState<AmapSupplier[]>([])

  const load = useCallback(async () => {
    setAmaps(await api.amaps())
    setPeriods(amapId ? await api.periods(amapId) : [])
    setNotificationsReady((await api.notificationStatus()).ready)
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
  const onEdit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = e.currentTarget
    void run(async () => {
      await api.updatePeriod(selectedId, field(form, 'start'), field(form, 'end'))
      setEditing(false)
    })
  }
  const onDelete = () =>
    run(async () => {
      if (!confirm(t('confirmDelete'))) return
      await api.deletePeriod(selectedId)
      setSelectedId('')
      setEditing(false)
    })
  const onOpen = () =>
    run(async () => {
      if (!confirm(t('confirmOpen'))) return
      setOpening(await api.open(selectedId))
    })

  const status = (p: SubscriptionPeriod) =>
    p.status === 'DRAFT' ? <Badge tone="neutral">{t('draft')}</Badge> : <Badge tone="success">{t('open')}</Badge>

  return (
    <AppShell
      role="manager"
      active="periods"
     
      user={{ name: t('manager'), detail: amapName || '—' }}
    >
      <PageHeader
        eyebrow={`${t('kicker')}${amapName ? ` · ${amapName}` : ''}`}
        title={t('title')}
        actions={
          <>
            <LanguageSwitch />
            {amapId && manages(amapId) && !creating && <Button onClick={() => setCreating(true)}>{t('newPeriod')}</Button>}
          </>
        }
      />

      {error !== undefined && (
        <div className="periods-toast">
          <Notice tone="error">
            <span>{errorText(error)}</span>
            <Button variant="link" aria-label={t('closeMessage')} onClick={() => setError(undefined)}>
              ×
            </Button>
          </Notice>
        </div>
      )}

      <Card title={t('amapTitle')}>
        <div className="ui-form-row">
          <SelectField label={t('amap')} value={amapId} onChange={(e) => chooseAmap(e.target.value)}>
            <option value="">{t('chooseAmap')}</option>
            {amaps.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </SelectField>
          {me.fairAdministrator && (
            <form className="periods-inline" onSubmit={onAmap}>
              <TextField label={t('newAmapLabel')} name="name" placeholder={t('newAmap')} required />
              <Button variant="secondary">{t('addAmap')}</Button>
            </form>
          )}
        </div>
        <p className="periods-hint">{t('temporary')}</p>
      </Card>

      {!amapId && (
        <Card title={t('chooseAmapTitle')}>
          <p className="periods-hint">{t('chooseAmapText')}</p>
        </Card>
      )}

      {amapId && manages(amapId) && <AmapProducers amapId={amapId} onError={setError} onChange={setSuppliers} />}

      {amapId && creating && (
        <Card highlight title={t('newPeriodTitle')}>
          <form className="ui-form" onSubmit={onPeriod}>
            <p className="periods-hint">{t('newPeriodHint')}</p>
            <div className="ui-form-row">
              <TextField label={t('start')} type="date" name="start" required />
              <TextField label={t('end')} type="date" name="end" required />
            </div>
            <div className="ui-actions">
              <Button type="submit">{t('create')}</Button>
              <Button type="button" variant="secondary" onClick={() => setCreating(false)}>
                {t('cancel')}
              </Button>
            </div>
          </form>
        </Card>
      )}

      {amapId && (
        <Card title={t('periods')}>
          {periods.length === 0 ? (
            <p className="periods-hint">{t('noPeriods')}</p>
          ) : (
            <Table columns={[t('colPeriod'), t('start'), t('end'), t('deliveries'), t('colStatus'), '']}>
              {periods.map((p) => (
                <tr key={p.id} className={p.id === selectedId ? 'periods-selected' : undefined}>
                  <td>
                    <strong>{periodName(p.start, p.end, lang)}</strong>
                  </td>
                  <td>{formatDate(p.start)}</td>
                  <td>{formatDate(p.end)}</td>
                  <td>{p.deliveryDates.length}</td>
                  <td>{status(p)}</td>
                  <td>
                    <Button
                      variant="link"
                      aria-expanded={p.id === selectedId}
                      aria-label={t('showDatesOf', { name: periodName(p.start, p.end, lang) })}
                      onClick={() => {
                        setSelectedId(p.id === selectedId ? '' : p.id)
                        setOpening(undefined)
                        setEditing(false)
                      }}
                    >
                      {p.id === selectedId ? t('hideDates') : t('showDates')}
                    </Button>
                  </td>
                </tr>
              ))}
            </Table>
          )}
        </Card>
      )}

      {selected && (
        <Card highlight title={`${t('deliveryDates')} · ${periodName(selected.start, selected.end, lang)}`} aside={status(selected)}>
          <p className="periods-hint">
            {selected.status === 'DRAFT'
              ? t('between', { start: formatDate(selected.start), end: formatDate(selected.end) })
              : t('locked')}
          </p>

          {selected.status === 'DRAFT' &&
            (editing ? (
              <form className="ui-form periods-edit" onSubmit={onEdit}>
                <div className="ui-form-row">
                  <TextField label={t('start')} type="date" name="start" defaultValue={selected.start} required />
                  <TextField label={t('end')} type="date" name="end" defaultValue={selected.end} required />
                </div>
                <div className="ui-actions">
                  <Button type="submit">{t('save')}</Button>
                  <Button type="button" variant="secondary" onClick={() => setEditing(false)}>
                    {t('cancel')}
                  </Button>
                </div>
              </form>
            ) : (
              <div className="ui-actions periods-edit">
                <Button variant="secondary" onClick={() => setEditing(true)}>
                  {t('editPeriod')}
                </Button>
                <Button variant="link" onClick={onDelete}>
                  {t('deletePeriod')}
                </Button>
              </div>
            ))}

          {selected.deliveryDates.length === 0 ? (
            <p className="periods-hint">{t('noDates')}</p>
          ) : (
            <ul className="periods-dates">
              {selected.deliveryDates.map((d) => (
                <li key={d.id}>
                  <span className="periods-day">{weekday(d.date, lang)}</span>
                  <span className="periods-date">{formatDate(d.date)}</span>
                  {selected.status === 'DRAFT' && (
                    <button
                      className="periods-remove"
                      aria-label={t('remove', { date: formatDate(d.date) })}
                      title={t('remove', { date: formatDate(d.date) })}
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
            <div className="ui-form">
              <form className="periods-inline" onSubmit={onDate}>
                <TextField
                  label={t('deliveryDate')}
                  type="date"
                  name="date"
                  min={selected.start}
                  max={selected.end}
                  required
                />
                <Button variant="secondary">{t('addDate')}</Button>
              </form>
              <Notice>
                <div className="periods-open">
                  <span>
                    <strong>{t('ready')}</strong> {t('readyText', { amap: amapName })}
                    {selected.deliveryDates.length === 0 && <> {t('addOneFirst')}</>}
                    {!suppliers.some((s) => s.active) && <span className="periods-failed">{t('noActiveSuppliers')}</span>}
                    {!notificationsReady && <span className="periods-failed">{t('notReady')}</span>}
                  </span>
                  <Button onClick={onOpen} disabled={selected.deliveryDates.length === 0 || !notificationsReady}>
                    {t('openButton')}
                  </Button>
                </div>
              </Notice>
            </div>
          )}

          {opening && opening.period.id === selected.id && (
            <div className="periods-result">
              <Notice>
                <span>
                  <strong>{t('opened')}</strong>{' '}
                  {opening.notifications.length === 0
                    ? t('noProducers')
                    : t('notified', {
                        sent: opening.notifications.filter((n) => n.status === 'SENT').length,
                        total: opening.notifications.length,
                      })}
                  {opening.notifications
                    .filter((n) => n.status === 'FAILED')
                    .map((n) => (
                      <span key={n.producerId} className="periods-failed">
                        {t(n.reason === 'NO_EMAIL_ADDRESS' ? 'noEmail' : 'failed', { name: n.producerName })}
                      </span>
                    ))}
                </span>
              </Notice>
            </div>
          )}
        </Card>
      )}
    </AppShell>
  )
}
