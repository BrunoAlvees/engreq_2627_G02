import { type FormEvent, useCallback, useEffect, useState } from 'react'
import { useLanguage, useT } from '../i18n/language.ts'
import { farmsWith } from '../session/api.ts'
import { useSession } from '../session/SessionContext.ts'
import { ApiError } from '../shared/apiError.ts'
import type { AMAP } from '../subscriptionPeriods/api.ts'
import { AppShell, Badge, Button, Card, Notice, PageHeader, SelectField, Table } from '../ui'
import { type FarmAmap, farmApi } from './api.ts'
import { type Key, messages } from './messages.ts'
import './farm.css'

// Task T7 (FR-08), the farm's side of its link with each AMAP, for its people with MEMBERS (provisional): the farm
// applies to an AMAP saying what it produces and how (AC13; Q-T7-9 provisional: a short text), answers an AMAP's
// invitation (AC14), or withdraws an application not answered yet. It supplies the AMAP only after the acceptance.
export default function FarmAmaps() {
  const { lang } = useLanguage()
  const t = useT(messages)
  const me = useSession()
  const farms = farmsWith(me, 'MEMBERS')
  const [producerId, setProducerId] = useState(farms[0]?.id ?? '')
  const [links, setLinks] = useState<FarmAmap[]>([])
  const [all, setAll] = useState<AMAP[]>([])
  const [busy, setBusy] = useState(false)
  const [toast, setToast] = useState<string>()
  const [error, setError] = useState<unknown>()
  const farmName = farms.find((f) => f.id === producerId)?.name ?? ''

  const load = useCallback(async () => {
    if (!producerId) return
    const [l, a] = await Promise.all([farmApi.amaps(producerId), farmApi.allAmaps()])
    setLinks(l)
    setAll(a)
  }, [producerId])
  useEffect(() => {
    load().catch(setError)
  }, [load])

  const errorText = (e: unknown) => {
    const key = `err_${e instanceof ApiError ? e.code : 'UNKNOWN'}`
    return key in messages[lang] ? t(key as Key) : t('err_UNKNOWN')
  }
  const act = async (action: () => Promise<unknown>) => {
    setBusy(true)
    setError(undefined)
    setToast(undefined)
    try {
      await action()
      setToast(t('savedToast'))
      return true
    } catch (e) {
      setError(e)
      return false
    } finally {
      await load().catch(setError)
      setBusy(false)
    }
  }
  const apply = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = e.currentTarget
    const amapId = (form.elements.namedItem('amap') as HTMLSelectElement).value
    const text = (form.elements.namedItem('application') as HTMLTextAreaElement).value.trim()
    if (await act(() => farmApi.apply(producerId, amapId, text))) form.reset()
  }

  // after a rejection the farm may apply again
  const linked = new Set(links.filter((l) => l.status !== 'REJECTED').map((l) => l.amap.id))
  const others = all.filter((a) => !linked.has(a.id)).sort((x, y) => x.name.localeCompare(y.name))

  return (
    <AppShell role="producer" active="farm-amaps" user={{ name: farmName || t('kicker'), detail: t('amapsTitle') }}>
      <PageHeader eyebrow={`${t('kicker')}${farmName ? ` · ${farmName}` : ''}`} title={t('amapsTitle')} />
      <div className="farm-stack">
        {farms.length > 1 && (
          <SelectField label={t('farm')} value={producerId} onChange={(e) => setProducerId(e.target.value)}>
            {farms.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
          </SelectField>
        )}
        {error !== undefined && <Notice tone="error">{errorText(error)}</Notice>}
        {toast && <Notice>{toast}</Notice>}

        <Card title={t('amapsCard')}>
          <p className="farm-hint">{t('amapsHint')}</p>
          {links.length === 0 ? <p className="farm-hint">{t('noLinks')}</p> : (
            <Table columns={[t('colAmap'), t('colState'), '']}>
              {links.map((l) => (
                <tr key={l.amap.id}>
                  <td>{l.amap.name}</td>
                  <td><Badge tone={l.status === 'ACTIVE' ? 'success' : l.status === 'INACTIVE' || l.status === 'REJECTED' ? 'neutral' : 'warning'}>{t(`st_${l.status}` as Key)}</Badge>
                    {l.status === 'REJECTED' && l.rejectionReason && <p className="farm-hint">{t('rejectionWhy', { reason: l.rejectionReason })}</p>}</td>
                  <td>
                    <div className="farm-actions">
                      {l.status === 'INVITED' && (
                        <>
                          <Button disabled={busy} onClick={() => act(() => farmApi.accept(producerId, l.amap.id))}>{t('accept')}</Button>
                          <Button variant="secondary" disabled={busy} onClick={() => act(() => farmApi.removeLink(producerId, l.amap.id))}>{t('decline')}</Button>
                        </>
                      )}
                      {l.status === 'APPLIED' && (
                        <Button variant="link" disabled={busy} onClick={() => act(() => farmApi.removeLink(producerId, l.amap.id))}>{t('withdraw')}</Button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </Table>
          )}
        </Card>

        <Card title={t('applyTitle')}>
          <p className="farm-hint">{t('applyHint')}</p>
          {others.length === 0 ? <p className="farm-hint">{t('noOtherAmaps')}</p> : (
            <form className="ui-form" onSubmit={apply}>
              <SelectField label={t('colAmap')} name="amap" required defaultValue="">
                <option value="" disabled>{t('chooseAmap')}</option>
                {others.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </SelectField>
              <label className="ui-field">{t('application')}
                <textarea className="ui-input farm-text" name="application" required maxLength={1000} />
              </label>
              <div className="ui-actions">
                <Button type="submit" disabled={busy}>{t('apply')}</Button>
              </div>
            </form>
          )}
        </Card>
      </div>
    </AppShell>
  )
}
