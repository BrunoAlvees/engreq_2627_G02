import { type FormEvent, useCallback, useEffect, useState } from 'react'
import { api as catalogueApi } from '../catalogue/api.ts'
import { useLanguage, useT } from '../i18n/language.ts'
import LanguageSwitch from '../i18n/LanguageSwitch.tsx'
import { useSession } from '../session/SessionContext.ts'
import { ApiError } from '../shared/apiError.ts'
import { type AMAP, api, type Producer } from '../subscriptionPeriods/api.ts'
import { AppShell, Button, Card, Notice, PageHeader, Table, TextField } from '../ui'
import { type Key, messages } from './messages.ts'
import './admin.css'

// Task T6: the FAIR administrator's screen. FAIR creates the AMAPs and the farms (persona walkthrough 09/12: the
// administrator had no screen of their own). Registration with documents and authorisation (FR-01) is backlog.
export default function Admin() {
  const { lang } = useLanguage()
  const t = useT(messages)
  const me = useSession()
  const [amaps, setAmaps] = useState<AMAP[]>([])
  const [farms, setFarms] = useState<Producer[]>([])
  const [saved, setSaved] = useState('')
  const [error, setError] = useState<unknown>()

  const load = useCallback(async () => {
    const [a, f] = await Promise.all([api.amaps(), api.producers()])
    setAmaps([...a].sort((x, y) => x.name.localeCompare(y.name)))
    setFarms([...f].sort((x, y) => x.name.localeCompare(y.name)))
  }, [])

  useEffect(() => {
    load().catch(setError)
  }, [load])

  const run = async (what: string, action: () => Promise<unknown>) => {
    try {
      setError(undefined)
      setSaved('')
      await action()
      await load()
      setSaved(what)
    } catch (e) {
      setError(e)
    }
  }
  const field = (form: HTMLFormElement, name: string) => (form.elements.namedItem(name) as HTMLInputElement).value.trim()

  const onAmap = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = e.currentTarget
    void run('amap', async () => {
      await api.createAmap(field(form, 'name'))
      form.reset()
    })
  }
  const onFarm = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = e.currentTarget
    const email = field(form, 'email')
    void run('farm', async () => {
      const farm = await catalogueApi.createProducer(field(form, 'name'))
      if (email) await api.setProducerEmail(farm.id, email)
      form.reset()
    })
  }
  const errorKey = `err_${error instanceof ApiError ? error.code : 'UNKNOWN'}`

  return (
    <AppShell role="admin" active="admin" user={{ name: me.person.name, detail: 'FAIR' }}>
      <PageHeader eyebrow={t('kicker')} title={t('title')} actions={<LanguageSwitch />} />
      {error !== undefined && <Notice tone="error">{errorKey in messages[lang] ? t(errorKey as Key) : t('err_UNKNOWN')}</Notice>}

      <div className="ui-grid-2">
        <Card title={t('amapsTitle')}>
          <p className="admin-hint">{t('amapsHint')}</p>
          {amaps.length === 0 ? (
            <p className="admin-hint">{t('noAmaps')}</p>
          ) : (
            <Table columns={[t('colName')]}>
              {amaps.map((a) => (
                <tr key={a.id}>
                  <td>{a.name}</td>
                </tr>
              ))}
            </Table>
          )}
          <form className="admin-inline" onSubmit={onAmap}>
            <TextField label={t('newAmap')} name="name" required />
            <Button variant="secondary">{t('addAmap')}</Button>
          </form>
          {saved === 'amap' && <p className="admin-saved">{t('saved')}</p>}
        </Card>

        <Card title={t('farmsTitle')}>
          <p className="admin-hint">{t('farmsHint')}</p>
          {farms.length === 0 ? (
            <p className="admin-hint">{t('noFarms')}</p>
          ) : (
            <Table columns={[t('colName'), t('colEmail')]}>
              {farms.map((f) => (
                <tr key={f.id}>
                  <td>{f.name}</td>
                  <td>{f.email ?? t('noEmail')}</td>
                </tr>
              ))}
            </Table>
          )}
          <form className="admin-inline" onSubmit={onFarm}>
            <TextField label={t('newFarm')} name="name" required />
            <TextField label={t('farmEmail')} name="email" type="email" />
            <Button variant="secondary">{t('addFarm')}</Button>
          </form>
          {saved === 'farm' && <p className="admin-saved">{t('saved')}</p>}
        </Card>
      </div>
      <p className="admin-hint">{t('accountsHint')}</p>
    </AppShell>
  )
}
