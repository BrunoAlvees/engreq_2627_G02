import { type FormEvent, useCallback, useEffect, useState } from 'react'
import PhotoField from '../catalogue/PhotoField.tsx'
import '../catalogue/catalogue.css' // the photo field's layout
import { useLanguage, useT } from '../i18n/language.ts'
import LanguageSwitch from '../i18n/LanguageSwitch.tsx'
import { useSession } from '../session/SessionContext.ts'
import { ApiError } from '../shared/apiError.ts'
import { type AMAP, api, periodName, type Producer, type SubscriptionPeriod } from '../subscriptionPeriods/api.ts'
import { AppShell, Badge, Button, Modal, Notice, PageHeader, TextField } from '../ui'
import { type Key, messages } from './messages.ts'
import './admin.css'

type AmapCard = AMAP & { activeFarms: number; periods: SubscriptionPeriod[] }
type FarmCard = Producer & { amaps: { amap: AMAP; active: boolean }[] }
type Dialog = { kind: 'amap' } | { kind: 'farm'; farm?: FarmCard }

// Task T6: the FAIR administrator's screen. FAIR creates the AMAPs and the farms (persona walkthrough 09/12).
// Redesigned on 09/12 (Bruno): AMAPs and farms as cards with what matters at a glance (farms and periods of each
// AMAP; photo, email and AMAPs of each farm); creating and editing in a modal. Registration with documents and
// authorisation (FR-01) is backlog.
export default function Admin() {
  const { lang } = useLanguage()
  const t = useT(messages)
  const me = useSession()
  const [amaps, setAmaps] = useState<AmapCard[]>([])
  const [farms, setFarms] = useState<FarmCard[]>([])
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const [saved, setSaved] = useState(false)
  const [broken, setBroken] = useState<string[]>([])
  const [error, setError] = useState<unknown>()

  const load = useCallback(async () => {
    const [a, f] = await Promise.all([api.amaps(), api.producers()])
    const amapCards = await Promise.all(
      a.map(async (amap) => {
        const [suppliers, periods] = await Promise.all([api.suppliers(amap.id), api.periods(amap.id)])
        return { ...amap, activeFarms: suppliers.filter((s) => s.active).length, periods }
      }),
    )
    const farmCards = await Promise.all(f.map(async (farm) => ({ ...farm, amaps: await api.amapsOf(farm.id) })))
    setAmaps(amapCards.sort((x, y) => x.name.localeCompare(y.name)))
    setFarms(farmCards.sort((x, y) => x.name.localeCompare(y.name)))
  }, [])

  useEffect(() => {
    load().catch(setError)
  }, [load])

  const run = async (action: () => Promise<unknown>) => {
    try {
      setError(undefined)
      setSaved(false)
      await action()
      setDialog(null)
      await load()
      setSaved(true)
    } catch (e) {
      setError(e)
    }
  }
  const field = (form: HTMLFormElement, name: string) => (form.elements.namedItem(name) as HTMLInputElement).value.trim()

  const onAmap = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = e.currentTarget
    void run(() => api.createAmap(field(form, 'name')))
  }
  const onFarm = (e: FormEvent<HTMLFormElement>, farm?: FarmCard) => {
    e.preventDefault()
    const form = e.currentTarget
    const body = { name: field(form, 'name'), email: field(form, 'email') || null, photoUrl: field(form, 'photoUrl') || null }
    void run(() => (farm ? api.updateProducer(farm.id, body) : api.createProducer(body)))
  }
  const errorKey = `err_${error instanceof ApiError ? error.code : 'UNKNOWN'}`
  const errorText = errorKey in messages[lang] ? t(errorKey as Key) : t('err_UNKNOWN')

  const lastPeriod = (periods: SubscriptionPeriod[]) => [...periods].sort((x, y) => y.start.localeCompare(x.start))[0]
  const editingFarm = dialog?.kind === 'farm' ? dialog.farm : undefined

  return (
    <AppShell role="admin" active="admin" user={{ name: me.person.name, detail: 'FAIR' }}>
      <PageHeader
        eyebrow={t('kicker')}
        title={t('title')}
        actions={
          <>
            <LanguageSwitch />
            <Button variant="secondary" onClick={() => setDialog({ kind: 'amap' })}>
              {t('newAmapButton')}
            </Button>
            <Button onClick={() => setDialog({ kind: 'farm' })}>{t('newFarmButton')}</Button>
          </>
        }
      />

      {(error !== undefined || saved) && (
        <div className="admin-toast">
          <Notice tone={error !== undefined ? 'error' : undefined}>
            <span>{error !== undefined ? errorText : t('saved')}</span>
            <Button variant="link" aria-label={t('close')} onClick={() => (setError(undefined), setSaved(false))}>
              ×
            </Button>
          </Notice>
        </div>
      )}

      <section className="admin-section" aria-labelledby="admin-amaps">
        <div className="admin-section-head">
          <h2 id="admin-amaps">{t('amapsTitle')}</h2>
          <p className="admin-hint">{t('amapsHint')}</p>
        </div>
        {amaps.length === 0 ? (
          <p className="admin-hint">{t('noAmaps')}</p>
        ) : (
          <ul className="admin-grid">
            {amaps.map((a) => {
              const last = lastPeriod(a.periods)
              return (
                <li key={a.id} className="ui-card admin-card">
                  <span className="admin-tile admin-tile-amap" aria-hidden="true">
                    {a.name.replace(/^AMAP\s+/i, '').charAt(0)}
                  </span>
                  <div className="admin-card-text">
                    <strong>{a.name}</strong>
                    <small>
                      {t('activeFarms', { n: a.activeFarms })} · {t('periodsCount', { n: a.periods.length })}
                    </small>
                    <small className="admin-card-status">
                      {last ? (
                        <>
                          {t('lastPeriod', { name: periodName(last.start, last.end, lang) })}{' '}
                          <Badge tone={last.status === 'OPEN' ? 'success' : 'neutral'}>
                            {t(last.status === 'OPEN' ? 'open' : 'draft')}
                          </Badge>
                        </>
                      ) : (
                        t('noPeriods')
                      )}
                    </small>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      <section className="admin-section" aria-labelledby="admin-farms">
        <div className="admin-section-head">
          <h2 id="admin-farms">{t('farmsTitle')}</h2>
          <p className="admin-hint">{t('farmsHint')}</p>
        </div>
        {farms.length === 0 ? (
          <p className="admin-hint">{t('noFarms')}</p>
        ) : (
          <ul className="admin-grid">
            {farms.map((f) => (
              <li key={f.id} className="ui-card admin-card">
                {f.photoUrl && !broken.includes(f.photoUrl) ? (
                  <img className="admin-tile" src={f.photoUrl} alt="" onError={() => setBroken((b) => [...b, f.photoUrl ?? ''])} />
                ) : (
                  <span className="admin-tile" aria-hidden="true">
                    {f.name.replace(/^Quinta\s+(d[aoe]s?\s+)?/i, '').charAt(0)}
                  </span>
                )}
                <div className="admin-card-text">
                  <strong>{f.name}</strong>
                  <small className={f.email ? undefined : 'admin-missing'}>{f.email ?? t('noEmailYet')}</small>
                  <small>
                    {f.amaps.length === 0
                      ? t('suppliesNone')
                      : t('supplies', {
                          amaps: f.amaps.map((s) => `${s.amap.name}${s.active ? '' : ` ${t('inactiveTag')}`}`).join(', '),
                        })}
                  </small>
                </div>
                <Button variant="link" aria-label={t('editOf', { name: f.name })} onClick={() => setDialog({ kind: 'farm', farm: f })}>
                  {t('edit')}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>
      <p className="admin-hint">{t('accountsHint')}</p>

      {dialog?.kind === 'amap' && (
        <Modal title={t('newAmapTitle')} hint={t('amapsHint')} closeLabel={t('close')} onClose={() => setDialog(null)}>
          <form className="ui-form" onSubmit={onAmap}>
            <TextField label={t('amapName')} name="name" required />
            <div className="ui-actions">
              <Button type="submit">{t('addAmap')}</Button>
              <Button type="button" variant="secondary" onClick={() => setDialog(null)}>
                {t('cancel')}
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {dialog?.kind === 'farm' && (
        <Modal
          title={t(editingFarm ? 'editFarmTitle' : 'newFarmTitle')}
          hint={t('farmsHint')}
          closeLabel={t('close')}
          onClose={() => setDialog(null)}
        >
          <form className="ui-form" onSubmit={(e) => onFarm(e, editingFarm)} key={editingFarm?.id ?? 'new'}>
            <TextField label={t('farmName')} name="name" defaultValue={editingFarm?.name} required />
            <TextField label={t('farmEmail')} name="email" type="email" defaultValue={editingFarm?.email ?? ''} />
            <PhotoField
              label={t('photo')}
              hint={t('photoHint')}
              uploading={t('photoUploading')}
              alt={t('photoAlt')}
              defaultUrl={editingFarm?.photoUrl ?? undefined}
              onError={setError}
            />
            <div className="ui-actions">
              <Button type="submit">{editingFarm ? t('save') : t('addFarm')}</Button>
              <Button type="button" variant="secondary" onClick={() => setDialog(null)}>
                {t('cancel')}
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </AppShell>
  )
}
