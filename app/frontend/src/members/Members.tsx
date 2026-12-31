import { type FormEvent, useEffect, useState } from 'react'
import { useLanguage, useT } from '../i18n/language.ts'
import { useSession } from '../session/SessionContext.ts'
import { ApiError } from '../shared/apiError.ts'
import { AppShell, Badge, Button, Card, formatDate, Modal, Notice, PageHeader, Table, TextField, Toast } from '../ui'
import { type CoProducer, type JoiningRequest, lisbonDay, type Manager, membersApi } from './api.ts'
import NamePersonForm from './NamePersonForm.tsx'
import { type Key, messages } from './messages.ts'
import './members.css'

const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Lisbon' }).format(new Date())

// Task T7, for the managers of the AMAP in use (AC6): the pending joining requests, approved or rejected one by one
// (AC3, AC4), and the AMAP's co-producers with their joining and leaving dates; a manager records that one left (AC7).
// AC12: the AMAP's managers, and naming another one by email.
export default function Members() {
  const { lang } = useLanguage()
  const t = useT(messages)
  const me = useSession()
  const amap = me.managedAmaps[0] // App narrows "who am I" to the AMAP in use
  const [requests, setRequests] = useState<JoiningRequest[]>([])
  const [coProducers, setCoProducers] = useState<CoProducer[]>([])
  const [managers, setManagers] = useState<Manager[]>([])
  const [leaving, setLeaving] = useState<CoProducer>()
  const [removing, setRemoving] = useState<Manager>()
  const [busy, setBusy] = useState('')
  const [toast, setToast] = useState<string>()
  const [error, setError] = useState<unknown>()

  const load = () =>
    Promise.all([membersApi.pendingRequests(amap.id), membersApi.coProducers(amap.id), membersApi.managers(amap.id)]).then(([r, c, m]) => {
      setRequests(r)
      setCoProducers(c)
      setManagers(m)
    })
  useEffect(() => {
    load().catch(setError)
  }, [amap.id])

  const errorText = (e: unknown) => {
    const key = `err_${e instanceof ApiError ? e.code : 'UNKNOWN'}`
    return key in messages[lang] ? t(key as Key) : t('err_UNKNOWN')
  }
  const addManager = async (person: { name: string; email: string }) => {
    setError(undefined)
    setToast(undefined)
    try {
      const named = await membersApi.addManager(amap.id, person)
      setToast(t(named.invited ? 'invitedToast' : 'namedToast', { name: named.person.name }))
      await load()
    } catch (err) {
      setError(err)
      throw err
    }
  }
  const removeManager = async (m: Manager) => {
    setBusy(m.id)
    setError(undefined)
    setToast(undefined)
    try {
      await membersApi.removeManager(amap.id, m.id)
      setToast(t('removedManagerToast', { name: m.name }))
    } catch (err) {
      setError(err)
    }
    await load().catch(setError)
    setBusy('')
  }
  const decide = async (r: JoiningRequest, status: 'APPROVED' | 'REJECTED') => {
    setBusy(r.id)
    setError(undefined)
    setToast(undefined)
    try {
      await membersApi.decide(amap.id, r.id, status)
      setToast(t(status === 'APPROVED' ? 'approvedToast' : 'rejectedToast', { name: r.person.name }))
    } catch (err) {
      setError(err)
    }
    await load().catch(setError)
    setBusy('')
  }

  return (
    <AppShell role="manager" active="members" user={{ name: me.person.name, detail: amap.name }}>
      <PageHeader eyebrow={`${t('manager')} · ${amap.name}`} title={t('membersTitle')} />
      <div className="members-stack">
        <Card title={t('requestsTitle')}>
          {requests.length === 0 ? <p>{t('noPending')}</p> : (
            <Table stack columns={[t('colName'), t('colEmail'), t('colPhone'), t('colRequested'), '']}>
              {requests.map((r) => (
                <tr key={r.id}>
                  <td>{r.person.name}</td>
                  <td>{r.person.email}</td>
                  <td data-label={t('colPhone')}>{r.person.phone ?? '—'}</td>
                  <td data-label={t('colRequested')}>{lisbonDay(r.requestedAt)}</td>
                  <td>
                    <div className="members-actions">
                      <Button disabled={busy === r.id} onClick={() => decide(r, 'APPROVED')}>{t('approve')}</Button>
                      <Button variant="secondary" disabled={busy === r.id} onClick={() => decide(r, 'REJECTED')}>{t('reject')}</Button>
                    </div>
                  </td>
                </tr>
              ))}
            </Table>
          )}
        </Card>
        <Card title={t('coProducersTitle')}>
          {coProducers.length === 0 ? <p>{t('noCoProducers')}</p> : (
            <Table stack columns={[t('colName'), t('colEmail'), t('colJoined'), t('colStatus'), '']}>
              {coProducers.map((c) => (
                <tr key={c.id}>
                  <td>{c.name}</td>
                  <td>{c.email}</td>
                  <td data-label={t('colJoined')}>{formatDate(c.joinedOn)}</td>
                  <td>{c.leftOn ? <Badge tone="neutral">{`${t('left')} ${formatDate(c.leftOn)}`}</Badge> : <Badge tone="success">{t('active')}</Badge>}</td>
                  <td>{!c.leftOn && <Button variant="link" onClick={() => { setLeaving(c); setToast(undefined) }}>{t('recordLeaving')}</Button>}</td>
                </tr>
              ))}
            </Table>
          )}
        </Card>
        <Card title={t('managersTitle')}>
          <p className="members-hint">{t('managersHint')}</p>
          <ul className="members-list members-managers">
            {managers.map((m) => (
              <li key={m.id}>
                <span>{m.name} {m.official && <Badge tone="success">{t('officialManager')}</Badge>}</span>
                <span className="members-hint">{m.email}</span>
                {m.canRemove && <Button variant="link" disabled={busy === m.id} onClick={() => { setRemoving(m); setToast(undefined) }}>{t('removeManager')}</Button>}
              </li>
            ))}
          </ul>
          <NamePersonForm nameLabel={t('personName')} emailLabel={t('personEmail')} submitLabel={t('addManager')} onSubmit={addManager} />
        </Card>
      </div>
      {leaving && (
        <LeavingModal amapId={amap.id} coProducer={leaving} errorText={errorText} onClose={() => setLeaving(undefined)}
          onSaved={() => { setToast(t('leftToast', { name: leaving.name })); setLeaving(undefined); load().catch(setError) }} />
      )}
      {removing && (
        <Modal title={t('removeManagerTitle', { name: removing.name })} hint={t('removeManagerHint')} closeLabel={t('close')} onClose={() => setRemoving(undefined)}>
          <div className="ui-actions">
            <Button type="button" variant="secondary" onClick={() => setRemoving(undefined)}>{t('cancel')}</Button>
            <Button type="button" onClick={() => { setRemoving(undefined); void removeManager(removing) }}>{t('removeManager')}</Button>
          </div>
        </Modal>
      )}
      {error !== undefined ? <Toast tone="error" onClose={() => setError(undefined)}>{errorText(error)}</Toast>
        : toast && <Toast onClose={() => setToast(undefined)}>{toast}</Toast>}
    </AppShell>
  )
}

function LeavingModal(props: {
  amapId: string; coProducer: CoProducer; onClose: () => void; onSaved: () => void; errorText: (e: unknown) => string
}) {
  const t = useT(messages)
  const [date, setDate] = useState(today())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>()
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(undefined)
    try {
      await membersApi.recordLeaving(props.amapId, props.coProducer.id, date)
      props.onSaved()
    } catch (err) {
      setError(err)
      setBusy(false)
    }
  }
  return (
    <Modal title={t('leavingTitle', { name: props.coProducer.name })} hint={t('leavingHint')} closeLabel={t('close')} onClose={props.onClose}>
      <form className="ui-form" onSubmit={submit}>
        <TextField label={t('leftOn')} type="date" value={date} min={props.coProducer.joinedOn} max={today()} required
          onChange={(e) => setDate(e.target.value)} />
        {error !== undefined && <Notice tone="error">{props.errorText(error)}</Notice>}
        <div className="ui-actions">
          <Button type="button" variant="secondary" onClick={props.onClose}>{t('cancel')}</Button>
          <Button type="submit" disabled={busy}>{t('save')}</Button>
        </div>
      </form>
    </Modal>
  )
}
