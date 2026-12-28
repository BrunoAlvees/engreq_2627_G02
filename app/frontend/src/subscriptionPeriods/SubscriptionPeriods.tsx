import { type FormEvent, useCallback, useEffect, useState } from 'react'
import { useLanguage, useT } from '../i18n/language.ts'
import LanguageSwitch from '../i18n/LanguageSwitch.tsx'
import { AppShell, Badge, Button, Card, Modal, Notice, PageHeader, SelectField, Table, TextField, formatDate } from '../ui'
import { type AMAP, type AmapSupplier, api, ApiError, type PeriodOpening, periodName, type SubscriptionPeriod, weekday } from './api.ts'
import { type Key, messages } from './messages.ts'
import { endAfterMonths } from './recurrence.ts'
import RepeatedDates from './RepeatedDates.tsx'
import SubscriptionDeadline from '../subscriptions/SubscriptionDeadline.tsx'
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
  // 09/12 (Bruno): the new period form in a modal, with quick lengths and the delivery dates at once.
  const [draft, setDraft] = useState({ start: '', end: '' })
  const [datesNow, setDatesNow] = useState(true)
  const [newDates, setNewDates] = useState<string[]>([])
  const [addingSeveral, setAddingSeveral] = useState(false)
  const [info, setInfo] = useState('')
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
  useEffect(() => {
    setSuppliers([])
    if (amapId && me.managedAmaps.some((m) => m.id === amapId)) api.suppliers(amapId).then(setSuppliers, setError)
  }, [amapId])

  const run = async (action: () => Promise<void>) => {
    try {
      setError(undefined)
      setInfo('')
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
  // Each date is still added as one DeliveryDate (POST), in calendar order.
  const addDates = async (periodId: string, dates: string[]) => {
    for (const date of dates) await api.addDate(periodId, date)
    if (dates.length > 0) setInfo(t('addedDates', { n: dates.length }))
  }
  const startCreating = () => {
    setDraft({ start: '', end: '' })
    setDatesNow(true)
    setNewDates([])
    setCreating(true)
  }
  const onPeriod = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    void run(async () => {
      const period = await api.createPeriod(amapId, draft.start, draft.end)
      setSelectedId(period.id)
      setOpening(undefined)
      setCreating(false)
      if (datesNow) await addDates(period.id, newDates)
    })
  }
  const onSeveral = () =>
    run(async () => {
      await addDates(selectedId, newDates)
      setAddingSeveral(false)
    })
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
  // Opening waits for the emails, which takes a few seconds: the button says so and cannot be pressed twice
  // (Bruno, 09/12: in production the page looked unchanged while the emails were being sent).
  const [sending, setSending] = useState(false)
  const onOpen = async () => {
    if (!confirm(t('confirmOpen'))) return
    setSending(true)
    await run(async () => {
      setOpening(await api.open(selectedId))
    })
    setSending(false)
  }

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
            {amapId && manages(amapId) && <Button onClick={startCreating}>{t('newPeriod')}</Button>}
          </>
        }
      />

      {info && error === undefined && (
        <div className="periods-toast">
          <Notice>
            <span>{info}</span>
            <Button variant="link" aria-label={t('closeMessage')} onClick={() => setInfo('')}>
              ×
            </Button>
          </Notice>
        </div>
      )}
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

      {/* The AMAP choice only shows when there is a choice to make (a manager of one AMAP goes straight to it);
          new AMAPs are created on the FAIR administration screen. */}
      {(amaps.length > 1 || !amapId) && (
        <Card title={t('amapTitle')}>
          <div className="periods-amap">
            <SelectField label={t('amap')} value={amapId} onChange={(e) => chooseAmap(e.target.value)}>
              <option value="">{t('chooseAmap')}</option>
              {amaps.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </SelectField>
          </div>
          <p className="periods-hint">{t('temporary')}</p>
        </Card>
      )}

      {!amapId && (
        <Card title={t('chooseAmapTitle')}>
          <p className="periods-hint">{t('chooseAmapText')}</p>
        </Card>
      )}

      {amapId && creating && (
        <Modal title={t('newPeriodTitle')} hint={t('newPeriodHint')} closeLabel={t('closePanel')} onClose={() => setCreating(false)}>
          <form className="ui-form" onSubmit={onPeriod}>
            <div className="ui-form-row">
              <TextField
                label={t('start')}
                type="date"
                value={draft.start}
                onChange={(e) => setDraft({ ...draft, start: e.target.value })}
                required
              />
              <TextField
                label={t('end')}
                type="date"
                value={draft.end}
                min={draft.start || undefined}
                onChange={(e) => setDraft({ ...draft, end: e.target.value })}
                required
              />
            </div>
            <div className="periods-durations" role="group" aria-label={t('duration')}>
              <span className="periods-hint">{t('durationHint')}</span>
              {[
                [3, 'months3'],
                [6, 'months6'],
                [12, 'year1'],
              ].map(([months, label]) => {
                const end = draft.start ? endAfterMonths(draft.start, months as number) : ''
                return (
                  <button
                    key={label}
                    type="button"
                    className={`ui-tab ${end && end === draft.end ? 'is-active' : ''}`}
                    disabled={!draft.start}
                    onClick={() => setDraft({ ...draft, end })}
                  >
                    {t(label as Key)}
                  </button>
                )
              })}
            </div>
            <label className="periods-check">
              <input type="checkbox" checked={datesNow} onChange={(e) => setDatesNow(e.target.checked)} />
              {t('datesNow')}
            </label>
            {datesNow && <RepeatedDates start={draft.start} end={draft.end} onChange={setNewDates} />}
            <div className="ui-actions">
              <Button type="submit">
                {datesNow && newDates.length > 0 ? t('createWithDates', { n: newDates.length }) : t('create')}
              </Button>
              <Button type="button" variant="secondary" onClick={() => setCreating(false)}>
                {t('cancel')}
              </Button>
            </div>
          </form>
        </Modal>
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

          {selected.status === 'DRAFT' && editing && (
            <Modal title={t('periodDatesTitle')} closeLabel={t('closePanel')} onClose={() => setEditing(false)}>
              <form className="ui-form" onSubmit={onEdit}>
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
            </Modal>
          )}
          {selected.status === 'DRAFT' && addingSeveral && (
            <Modal title={t('repeatTitle')} hint={t('repeatHint')} closeLabel={t('closePanel')} onClose={() => setAddingSeveral(false)}>
              <RepeatedDates
                start={selected.start}
                end={selected.end}
                existing={selected.deliveryDates.map((d) => d.date.slice(0, 10))}
                onChange={setNewDates}
              />
              <div className="ui-actions">
                <Button onClick={onSeveral} disabled={newDates.length === 0}>
                  {t('addTheseDates')}
                </Button>
                <Button variant="secondary" onClick={() => setAddingSeveral(false)}>
                  {t('cancel')}
                </Button>
              </div>
            </Modal>
          )}
          {selected.status === 'DRAFT' && (
              <div className="ui-actions periods-edit">
                <Button variant="secondary" onClick={() => setEditing(true)}>
                  {t('editPeriod')}
                </Button>
                <Button variant="link" onClick={onDelete}>
                  {t('deletePeriod')}
                </Button>
              </div>
          )}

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

          {selected.deliveryDates.length > 0 && (
            <SubscriptionDeadline periodId={selected.id} firstDelivery={selected.deliveryDates[0].date}
              deadline={selected.subscriptionDeadline} onSaved={load} />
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
                <Button type="button" variant="secondary" onClick={() => {
                  setNewDates([])
                  setAddingSeveral(true)
                }}>
                  {t('addSeveral')}
                </Button>
              </form>
              <Notice>
                <div className="periods-open">
                  <span>
                    <strong>{t('ready')}</strong> {t('readyText', { amap: amapName })}
                    {selected.deliveryDates.length === 0 && <> {t('addOneFirst')}</>}
                    {!suppliers.some((s) => s.active) && (
                      <span className="periods-failed">
                        {t('noActiveSuppliers')} <Button variant="link" onClick={() => window.location.assign('/farms')}>{t('goFarms')}</Button>
                      </span>
                    )}
                    {!notificationsReady && <span className="periods-failed">{t('notReady')}</span>}
                  </span>
                  <Button
                    onClick={() => void onOpen()}
                    disabled={sending || selected.deliveryDates.length === 0 || !notificationsReady}
                    aria-busy={sending}
                  >
                    {sending ? t('openingNow') : t('openButton')}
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
                  {' '}
                  <Button variant="link" onClick={() => window.location.assign('/')}>{t('whatNext')}</Button>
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
