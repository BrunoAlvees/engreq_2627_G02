import { type FormEvent, useCallback, useEffect, useState } from 'react'
import PhotoField from '../catalogue/PhotoField.tsx'
import '../catalogue/catalogue.css' // the photo field's layout
import { useLanguage, useT } from '../i18n/language.ts'
import LanguageSwitch from '../i18n/LanguageSwitch.tsx'
import { useSession } from '../session/SessionContext.ts'
import { ApiError } from '../shared/apiError.ts'
import { type AMAP, api, periodName, type Producer, type SubscriptionPeriod, type SupplyStatus } from '../subscriptionPeriods/api.ts'
import { AppShell, Badge, Button, Modal, Notice, PageHeader, SelectField, TextField } from '../ui'
import { isRegion, REGIONS, regionName } from '../visitors/regions.ts'
import { farmApi } from '../farm/api.ts'
import { membersApi, type PersonRef } from '../members/api.ts'
import { countKey } from './counts.ts'
import { type Key, messages } from './messages.ts'
import './admin.css'

type AmapCard = AMAP & { activeFarms: number; periods: SubscriptionPeriod[]; managers: PersonRef[] }
type FarmCard = Producer & { amaps: { amap: AMAP; status: SupplyStatus }[]; people: PersonRef[] }
type Dialog =
  | { kind: 'amap' }
  | { kind: 'farm'; farm?: FarmCard }
  | { kind: 'manager'; amap: AMAP } // T7 AC10
  | { kind: 'farmPerson'; farm: Producer } // T7 AC11
  | { kind: 'region'; amap: AMAP } // US10

// Task T6: the FAIR administrator's screen. FAIR creates the AMAPs and the farms (persona walkthrough 09/12).
// Redesigned on 09/12 (Bruno): AMAPs and farms as cards with what matters at a glance (farms and periods of each
// AMAP; photo, email and AMAPs of each farm); creating and editing in a modal. Registration with documents and
// authorisation (FR-01) is backlog.
// Task T7 (FR-06): creating an AMAP names its first manager (AC10) and creating a farm names its first person, who
// gets the farm's management role "Gestão" (AC11), by email; a person without an account gets an email with a link to
// choose the password. FAIR can also name them later from each card.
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
        const [suppliers, periods, managers] = await Promise.all([api.suppliers(amap.id), api.periods(amap.id), membersApi.managers(amap.id)])
        return { ...amap, activeFarms: suppliers.filter((s) => s.active).length, periods, managers }
      }),
    )
    const farmCards = await Promise.all(
      f.map(async (farm) => {
        const [amaps, people] = await Promise.all([api.amapsOf(farm.id), farmApi.people(farm.id)])
        return { ...farm, amaps, people: people.map((p) => p.person) }
      }),
    )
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

  const personOf = (form: HTMLFormElement) => ({ name: field(form, 'personName'), email: field(form, 'personEmail') })
  // T7: creates the AMAP or the farm, then names its first person. If naming fails (e.g. the email has no account and
  // no name was typed), what was created stays and the dialog to name the person opens with the error, so a second
  // click does not create it twice.
  const createThenName = async <T extends { id: string; name: string }>(
    create: () => Promise<T>,
    name: (created: T) => Promise<unknown>,
    retry: (created: T) => Dialog,
  ) => {
    setError(undefined)
    setSaved(false)
    let created: T
    try {
      created = await create()
    } catch (e) {
      setError(e)
      return
    }
    try {
      await name(created)
      setDialog(null)
      setSaved(true)
    } catch (e) {
      setDialog(retry(created))
      setError(e)
    }
    await load().catch(setError)
  }
  const onAmap = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = e.currentTarget
    const person = personOf(form)
    const region = field(form, 'region')
    void createThenName(() => api.createAmap(field(form, 'name'), isRegion(region) ? region : undefined), (amap) => membersApi.addManager(amap.id, person), (amap) => ({ kind: 'manager', amap }))
  }
  // US10: the region of an AMAP (its delivery place's district), so visitors find it by region.
  const onRegion = (e: FormEvent<HTMLFormElement>, amap: AMAP) => {
    e.preventDefault()
    const region = field(e.currentTarget, 'region')
    void run(() => api.setAmapRegion(amap.id, isRegion(region) ? region : null))
  }
  const regionField = (value?: string | null) => (
    <SelectField label={t('region')} name="region" defaultValue={value ?? ''}>
      <option value="">{t('noRegion')}</option>
      {REGIONS.map((r) => <option key={r} value={r}>{regionName(r, lang)}</option>)}
    </SelectField>
  )
  const onFarm = (e: FormEvent<HTMLFormElement>, farm?: FarmCard) => {
    e.preventDefault()
    const form = e.currentTarget
    const body = { name: field(form, 'name'), email: field(form, 'email') || null, photoUrl: field(form, 'photoUrl') || null }
    if (farm) {
      void run(() => api.updateProducer(farm.id, body))
      return
    }
    const person = personOf(form)
    void createThenName(() => api.createProducer(body), (created) => farmApi.addPerson(created.id, person), (created) => ({ kind: 'farmPerson', farm: created }))
  }
  const onPerson = (e: FormEvent<HTMLFormElement>, target: Dialog) => {
    e.preventDefault()
    const person = personOf(e.currentTarget)
    if (target.kind === 'manager') void run(() => membersApi.addManager(target.amap.id, person))
    if (target.kind === 'farmPerson') void run(() => farmApi.addPerson(target.farm.id, person))
  }
  const personFields = (
    <>
      <TextField label={t('personEmail')} name="personEmail" type="email" required autoComplete="off" />
      <TextField label={t('personName')} name="personName" autoComplete="off" />
      <p className="admin-hint">{t('personHint')}</p>
    </>
  )
  const names = (people: PersonRef[], none: string) => (people.length === 0 ? none : people.map((p) => p.name).join(', '))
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
                      {t(countKey('activeFarms', a.activeFarms), { n: a.activeFarms })} · {t(countKey('periodsCount', a.periods.length), { n: a.periods.length })}
                    </small>
                    <small className={a.region ? undefined : 'admin-missing'}>
                      {t('regionOf', { region: a.region ? regionName(a.region, lang) : t('noRegion') })}{' '}
                      <Button variant="link" aria-label={t('changeRegionOf', { name: a.name })} onClick={() => setDialog({ kind: 'region', amap: a })}>
                        {t('changeRegion')}
                      </Button>
                    </small>
                    <small className={a.managers.length === 0 ? 'admin-missing' : undefined}>
                      {t('managers', { names: names(a.managers, t('noManager')) })}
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
                  <Button variant="link" aria-label={t('nameManagerOf', { name: a.name })} onClick={() => setDialog({ kind: 'manager', amap: a })}>
                    {t('nameManager')}
                  </Button>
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
                          amaps: f.amaps.map((s) => `${s.amap.name}${s.status === 'ACTIVE' ? '' : ` ${t(`tag_${s.status}` as Key)}`}`).join(', '),
                        })}
                  </small>
                  <small className={f.people.length === 0 ? 'admin-missing' : undefined}>
                    {t('people', { names: names(f.people, t('noPeople')) })}
                  </small>
                </div>
                <div className="admin-card-actions">
                  <Button variant="link" aria-label={t('editOf', { name: f.name })} onClick={() => setDialog({ kind: 'farm', farm: f })}>
                    {t('edit')}
                  </Button>
                  <Button variant="link" aria-label={t('namePersonOf', { name: f.name })} onClick={() => setDialog({ kind: 'farmPerson', farm: f })}>
                    {t('namePerson')}
                  </Button>
                </div>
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
            {regionField()}
            <h3 className="admin-subtitle">{t('firstManager')}</h3>
            {personFields}
            <div className="ui-actions">
              <Button type="submit">{t('addAmap')}</Button>
              <Button type="button" variant="secondary" onClick={() => setDialog(null)}>
                {t('cancel')}
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {dialog?.kind === 'region' && (
        <Modal title={t('regionTitle', { name: dialog.amap.name })} hint={t('regionHint')} closeLabel={t('close')} onClose={() => setDialog(null)}>
          <form className="ui-form" onSubmit={(e) => onRegion(e, dialog.amap)}>
            {regionField(dialog.amap.region)}
            <div className="ui-actions">
              <Button type="submit">{t('save')}</Button>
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
            {!editingFarm && (
              <>
                <h3 className="admin-subtitle">{t('firstPerson')}</h3>
                {personFields}
              </>
            )}
            <div className="ui-actions">
              <Button type="submit">{editingFarm ? t('save') : t('addFarm')}</Button>
              <Button type="button" variant="secondary" onClick={() => setDialog(null)}>
                {t('cancel')}
              </Button>
            </div>
          </form>
        </Modal>
      )}
      {(dialog?.kind === 'manager' || dialog?.kind === 'farmPerson') && (
        <Modal
          title={dialog.kind === 'manager' ? t('nameManagerOf', { name: dialog.amap.name }) : t('namePersonOf', { name: dialog.farm.name })}
          hint={t(dialog.kind === 'manager' ? 'nameManagerHint' : 'namePersonHint')}
          closeLabel={t('close')}
          onClose={() => setDialog(null)}
        >
          <form className="ui-form" onSubmit={(e) => onPerson(e, dialog)}>
            {personFields}
            {error !== undefined && <Notice tone="error">{errorText}</Notice>}
            <div className="ui-actions">
              <Button type="submit">{t(dialog.kind === 'manager' ? 'nameManager' : 'namePerson')}</Button>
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
