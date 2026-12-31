import { type FormEvent, useEffect, useState } from 'react'
import { useLanguage, useT } from '../i18n/language.ts'
import { useSession } from '../session/SessionContext.ts'
import { ApiError } from '../shared/apiError.ts'
import { AppShell, Badge, Button, Card, Modal, Notice, PageHeader, SelectField, Table, TextField, Toast } from '../ui'
import { type AMAP, type FarmApplication, type FarmingMethod, type JoiningRequest, lisbonDay, membersApi } from './api.ts'
import { type Key, messages } from './messages.ts'
import { requestStatus } from './requestStatus.ts'
import { amapToJoin, joinIntent } from '../visitors/links.ts'
import { type Region, REGIONS, regionName } from '../visitors/regions.ts'
import { api as periodsApi } from '../subscriptionPeriods/api.ts'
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
  const [applying, setApplying] = useState(false)
  const [farmRequests, setFarmRequests] = useState<FarmApplication[]>([])
  const loadFarmRequests = () => membersApi.myFarmApplications().then(setFarmRequests)
  useEffect(() => {
    loadFarmRequests().catch(setError)
  }, [])
  // To choose between AMAPs: where each one is and which farms supply it (undefined: not read yet).
  const [farms, setFarms] = useState<Record<string, string[]>>({})
  useEffect(() => {
    for (const a of amaps) {
      periodsApi.suppliers(a.id).then(
        (list) => setFarms((f) => ({ ...f, [a.id]: list.filter((s) => s.active).map((s) => s.producer.name) })),
        () => {}, // the list of AMAPs is still usable without it
      )
    }
  }, [amaps])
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
  const statusBadge = (r: Pick<JoiningRequest, 'status'>) =>
    r.status === 'APPROVED' ? <Badge tone="success">{t('approved')}</Badge>
      : r.status === 'REJECTED' ? <Badge tone="neutral">{t('rejected')}</Badge>
        : <Badge tone="warning">{t('pending')}</Badge>

  return (
    // Someone who is not a co-producer yet sees only this item of the co-producer menu (the others need an AMAP).
    <AppShell role="coproducer" active="join" only={props.memberOf.length === 0 ? ['join', 'notifications'] : undefined}
      user={{ name: me.person.name, detail: me.person.email }}>
      <PageHeader eyebrow={t('joinKicker')} title={t('joinTitle')} />
      <div className="members-stack">
        {props.memberOf.length === 0 && <Notice>{t('noAmapYet')}</Notice>}
        <p className="members-hint">{t('joinIntro')}{' '}
          <Button variant="link" onClick={() => window.location.assign('/amaps')}>{t('seePublicOffer')}</Button>
        </p>
        {error !== undefined && <Notice tone="error">{errorText(error)}</Notice>}
        <Card title={t('amaps')}>
          {amaps.length === 0 ? <p>{t('noAmaps')}</p> : (
            <ul className="members-list">
              {amaps.map((a) => (
                <li key={a.id}>
                  <div>
                    <strong>{a.name}</strong>
                    <span className="members-detail">
                      {a.region && `${regionName(a.region, lang)} · `}
                      {farms[a.id] && (farms[a.id].length > 0 ? t('suppliedBy', { farms: farms[a.id].join(', ') }) : t('noFarmsYet'))}
                    </span>
                  </div>
                  {isMember(a.id) ? <Badge tone="success">{t('member')}</Badge>
                    : pending(a.id) ? <Badge tone="warning">{t('pending')}</Badge>
                      : <Button variant="secondary" onClick={() => { setAsking(a); setToast(undefined) }}>{t('askToJoin')}</Button>}
                </li>
              ))}
            </ul>
          )}
        </Card>
        {/* FR-08: a farm not on the platform yet applies here; a farm already registered uses "AMAP da quinta". */}
        <Card title={t('farmTitle')}>
          {me.farms.length === 0 ? (
            <>
              <p className="members-hint">{t('farmHint')}</p>
              {farmRequests.length > 0 && (
                <Table columns={[t('farmName'), 'AMAP', t('colRequested'), t('colStatus')]}>
                  {farmRequests.map((r) => (
                    <tr key={r.id}>
                      <td>{r.farmName}</td>
                      <td>{r.amap.name}</td>
                      <td>{lisbonDay(r.requestedAt)}</td>
                      <td>
                        {statusBadge(r)}
                        {r.status === 'REJECTED' && r.rejectionReason && <p className="members-hint">{t('rejectionWhy', { reason: r.rejectionReason })}</p>}
                      </td>
                    </tr>
                  ))}
                </Table>
              )}
              {props.memberOf.length === 0 ? (
                <p className="members-hint">{t('farmMembersOnly')}</p>
              ) : farmRequests.some((r) => r.status === 'PENDING') ? (
                <p className="members-hint">{t('farmWaiting')}</p>
              ) : (
                <Button variant="secondary" disabled={!amaps.some((a) => isMember(a.id))} onClick={() => setApplying(true)}>{t('farmApply')}</Button>
              )}
            </>
          ) : (
            <p className="members-hint">{t('farmRegistered')}{' '}
              <Button variant="link" onClick={() => window.location.assign('/farm-amaps')}>{t('farmGo')}</Button>
            </p>
          )}
        </Card>
        <Card title={t('myRequests')}>
          {requests.length === 0 ? <p>{t('noRequests')}</p> : (
            <Table columns={['AMAP', t('colRequested'), t('colStatus')]}>
              {requests.map((r) => (
                <tr key={r.id}>
                  <td>{r.amap.name}</td>
                  <td>{lisbonDay(r.requestedAt)}</td>
                  <td>
                    {requestStatus(r, props.memberOf) === 'LEFT' ? <Badge tone="neutral">{t('left')}</Badge> : statusBadge(r)}
                  </td>
                </tr>
              ))}
            </Table>
          )}
        </Card>
      </div>
      {applying && (
        <FarmModal amaps={amaps.filter((a) => isMember(a.id))} onClose={() => setApplying(false)} errorText={errorText}
          onSent={(amap) => { setToast(t('requestSent', { amap })); setApplying(false); loadFarmRequests().catch(setError) }} />
      )}
      {asking && (
        <JoinModal amap={asking} onClose={() => setAsking(undefined)} errorText={errorText}
          onSent={() => { setToast(t('requestSent', { amap: asking.name })); setAsking(undefined); load().catch(setError) }} />
      )}
      {toast && <Toast onClose={() => setToast(undefined)}>{toast}</Toast>}
    </AppShell>
  )
}

function FarmModal(props: { amaps: AMAP[]; onClose: () => void; onSent: (amap: string) => void; errorText: (e: unknown) => string }) {
  const t = useT(messages)
  const [amapId, setAmapId] = useState(props.amaps.length === 1 ? props.amaps[0].id : '')
  const [name, setName] = useState('')
  const { lang } = useLanguage()
  const [region, setRegion] = useState<Region | ''>('')
  const [mainProducts, setMainProducts] = useState('')
  const [farmingMethod, setFarmingMethod] = useState<FarmingMethod | ''>('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>()
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(undefined)
    try {
      await membersApi.applyWithFarm(amapId, { name, region: region as Region, mainProducts, farmingMethod: farmingMethod as FarmingMethod })
      // nothing changes for the person until the AMAP's management accepts
      props.onSent(props.amaps.find((a) => a.id === amapId)?.name ?? '')
    } catch (err) {
      setError(err)
      setBusy(false)
    }
  }
  return (
    <Modal title={t('farmApply')} hint={t('farmModalHint')} closeLabel={t('close')} onClose={props.onClose}>
      <form className="ui-form" onSubmit={submit}>
        <SelectField label={t('farmAmap')} value={amapId} onChange={(e) => setAmapId(e.target.value)} required>
          <option value="">{t('farmChooseAmap')}</option>
          {props.amaps.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
        </SelectField>
        <TextField label={t('farmName')} value={name} onChange={(e) => setName(e.target.value)} required />
        <SelectField label={t('farmRegion')} value={region} onChange={(e) => setRegion(e.target.value as Region)} required>
          <option value="">{t('farmChoose')}</option>
          {REGIONS.map((r) => <option key={r} value={r}>{regionName(r, lang)}</option>)}
        </SelectField>
        <label className="ui-field">{t('farmProducts')}
          <textarea className="ui-input" rows={3} maxLength={500} value={mainProducts} onChange={(e) => setMainProducts(e.target.value)} required />
        </label>
        <SelectField label={t('farmMethod')} value={farmingMethod} onChange={(e) => setFarmingMethod(e.target.value as FarmingMethod)} required>
          <option value="">{t('farmChoose')}</option>
          <option value="ORGANIC">{t('organic')}</option>
          <option value="NOT_ORGANIC">{t('notOrganic')}</option>
        </SelectField>
        {error !== undefined && <Notice tone="error">{props.errorText(error)}</Notice>}
        <div className="ui-actions">
          <Button type="button" variant="secondary" onClick={props.onClose}>{t('cancel')}</Button>
          <Button type="submit" disabled={busy}>{t('send')}</Button>
        </div>
      </form>
    </Modal>
  )
}

function JoinModal(props: { amap: AMAP; onClose: () => void; onSent: () => void; errorText: (e: unknown) => string }) {
  const t = useT(messages)
  const [accepted, setAccepted] = useState(false)
  const [reading, setReading] = useState(false)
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
        <Button type="button" variant="link" aria-expanded={reading} onClick={() => setReading(!reading)}>
          {t(reading ? 'hideTerms' : 'readTerms')}
        </Button>
        {reading && (
          <div className="members-terms">
            <strong>{t('termsDraft')}</strong>
            <p>{t('termsText', { amap: props.amap.name })}</p>
          </div>
        )}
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
