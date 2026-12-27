import { type FormEvent, useEffect, useState } from 'react'
import { useLanguage, useT } from '../i18n/language.ts'
import LanguageSwitch from '../i18n/LanguageSwitch.tsx'
import { useSession } from '../session/SessionContext.ts'
import { ApiError } from '../shared/apiError.ts'
import { AppShell, Badge, Button, Card, Modal, Notice, PageHeader, Table } from '../ui'
import { type AMAP, type JoiningRequest, lisbonDay, membersApi } from './api.ts'
import { type Key, messages } from './messages.ts'
import { amapToJoin, joinIntent } from '../visitors/links.ts'
import './members.css'

// Task T7: a signed-in person finds an AMAP and asks to join it, accepting its terms (AC2), and follows their
// requests (AC5). It is the first screen of a person without any AMAP (AC8), instead of an empty page.
// US10 (AC7): "Quero aderir" on the public page links here with ?join=<AMAP id>; once signed in (or with a new account),
// the request for that AMAP opens, ready to send.
export default function Join(props: { memberOf: { id: string }[] }) {
  const { lang } = useLanguage()
  const t = useT(messages)
  const me = useSession()
  const [amaps, setAmaps] = useState<AMAP[]>([])
  const [requests, setRequests] = useState<JoiningRequest[]>([])
  const [asking, setAsking] = useState<AMAP>()
  const [toast, setToast] = useState<string>()
  const [error, setError] = useState<unknown>()

  const load = () => Promise.all([membersApi.amaps(), membersApi.myRequests()]).then(([a, r]) => { setAmaps(a); setRequests(r); return { a, r } })
  useEffect(() => {
    const wanted = amapToJoin(window.location.search)
    if (wanted) window.history.replaceState(null, '', '/join') // a reload does not open it again
    load()
      .then(({ a, r }) => {
        const intent = joinIntent(wanted, a, r, props.memberOf)
        if (intent && 'open' in intent) setAsking(a.find((x) => x.id === intent.open))
        else if (intent) setToast(t(intent.notice))
      })
      .catch(setError)
    // only once, when the screen opens (with ?join= from the public page)
  }, [])

  const errorText = (e: unknown) => {
    const key = `err_${e instanceof ApiError ? e.code : 'UNKNOWN'}`
    return key in messages[lang] ? t(key as Key) : t('err_UNKNOWN')
  }
  // props.memberOf: every AMAP the person is a co-producer of (not only the one in use), so none is offered again.
  // A manager who is not a co-producer of their AMAP may still ask to join it.
  const isMember = (id: string) => props.memberOf.some((a) => a.id === id)
  const pending = (id: string) => requests.some((r) => r.amap.id === id && r.status === 'PENDING')
  const statusBadge = (r: JoiningRequest) =>
    r.status === 'APPROVED' ? <Badge tone="success">{t('approved')}</Badge>
      : r.status === 'REJECTED' ? <Badge tone="neutral">{t('rejected')}</Badge>
        : <Badge tone="warning">{t('pending')}</Badge>

  return (
    // Someone who is not a co-producer yet sees only this item of the co-producer menu (the others need an AMAP).
    <AppShell role="coproducer" active="join" only={props.memberOf.length === 0 ? ['join', 'notifications'] : undefined}
      user={{ name: me.person.name, detail: me.person.email }}>
      <PageHeader eyebrow={t('joinKicker')} title={t('joinTitle')} actions={<LanguageSwitch />} />
      <div className="members-stack">
        {props.memberOf.length === 0 && <Notice>{t('noAmapYet')}</Notice>}
        <p className="members-hint">{t('joinIntro')}{' '}
          <Button variant="link" onClick={() => window.location.assign('/amaps')}>{t('seePublicOffer')}</Button>
        </p>
        {error !== undefined && <Notice tone="error">{errorText(error)}</Notice>}
        {toast && <Notice>{toast}</Notice>}
        <Card title={t('amaps')}>
          {amaps.length === 0 ? <p>{t('noAmaps')}</p> : (
            <ul className="members-list">
              {amaps.map((a) => (
                <li key={a.id}>
                  <strong>{a.name}</strong>
                  {isMember(a.id) ? <Badge tone="success">{t('member')}</Badge>
                    : pending(a.id) ? <Badge tone="warning">{t('pending')}</Badge>
                      : <Button variant="secondary" onClick={() => { setAsking(a); setToast(undefined) }}>{t('askToJoin')}</Button>}
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title={t('myRequests')}>
          {requests.length === 0 ? <p>{t('noRequests')}</p> : (
            <Table columns={['AMAP', t('colRequested'), t('colStatus')]}>
              {requests.map((r) => (
                <tr key={r.id}>
                  <td>{r.amap.name}</td>
                  <td>{lisbonDay(r.requestedAt)}</td>
                  <td>{statusBadge(r)}</td>
                </tr>
              ))}
            </Table>
          )}
        </Card>
      </div>
      {asking && (
        <JoinModal amap={asking} onClose={() => setAsking(undefined)} errorText={errorText}
          onSent={() => { setToast(t('requestSent', { amap: asking.name })); setAsking(undefined); load().catch(setError) }} />
      )}
    </AppShell>
  )
}

function JoinModal(props: { amap: AMAP; onClose: () => void; onSent: () => void; errorText: (e: unknown) => string }) {
  const t = useT(messages)
  const [accepted, setAccepted] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>()
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(undefined)
    try {
      await membersApi.askToJoin(props.amap.id)
      props.onSent()
    } catch (err) {
      setError(err)
      setBusy(false)
    }
  }
  return (
    <Modal title={t('joinModalTitle', { amap: props.amap.name })} hint={t('joinModalHint')} closeLabel={t('close')} onClose={props.onClose}>
      <form className="ui-form" onSubmit={submit}>
        {/* FR-05 (Q-T7-4 provisional): one checkbox; the terms documents stay in the backlog (FR-39). */}
        <label className="members-check">
          <input type="checkbox" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} required />
          {t('acceptTerms', { amap: props.amap.name })}
        </label>
        {error !== undefined && <Notice tone="error">{props.errorText(error)}</Notice>}
        <div className="ui-actions">
          <Button type="button" variant="secondary" onClick={props.onClose}>{t('cancel')}</Button>
          <Button type="submit" disabled={!accepted || busy}>{t('send')}</Button>
        </div>
      </form>
    </Modal>
  )
}
