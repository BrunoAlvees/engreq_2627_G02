import { type FormEvent, useCallback, useEffect, useState } from 'react'
import { type Lang, useLanguage, useT } from '../i18n/language.ts'
import NamePersonForm from '../members/NamePersonForm.tsx'
import { type FarmPermission, farmsWith } from '../session/api.ts'
import { useSession } from '../session/SessionContext.ts'
import { ApiError } from '../shared/apiError.ts'
import { AppShell, Badge, Button, Card, Modal, Notice, PageHeader, SelectField, Table, TextField, Toast } from '../ui'
import { type FarmPerson, type FarmRole, farmApi, PERMISSIONS } from './api.ts'
import { type Key, messages } from './messages.ts'
import './farm.css'

type Dialog = { kind: 'roles'; person: FarmPerson } | { kind: 'role'; role?: FarmRole } | { kind: 'remove'; person: FarmPerson }
// The farm's management role: every permission, fixed (the backend answers 409 MANAGEMENT_ROLE_FIXED).
const MANAGEMENT_ROLE = 'Gestão'
// The farm wrote the names of its own roles; the management role comes with the platform, so its name is translated.
const roleName = (name: string, lang: Lang) => (lang === 'en' && name === MANAGEMENT_ROLE ? 'Management' : name)

// Task T7, for a farm's people with the MEMBERS permission (domain model D6): the farm's people with their roles and
// permissions (AC15); adding a person by email with chosen roles (AC12); changing a person's roles or removing them
// (AC17); the farm's roles, created with chosen permissions, changed, or deleted when no one has them (AC16). The
// backend keeps at least one person with MEMBERS (409 LAST_MEMBERS_PERSON).
export default function FarmPeople() {
  const { lang } = useLanguage()
  const t = useT(messages)
  const me = useSession()
  const farms = farmsWith(me, 'MEMBERS')
  const [producerId, setProducerId] = useState(farms[0]?.id ?? '')
  const [people, setPeople] = useState<FarmPerson[]>([])
  const [roles, setRoles] = useState<FarmRole[]>([])
  const [dialog, setDialog] = useState<Dialog>()
  const [toast, setToast] = useState<string>()
  const [error, setError] = useState<unknown>()
  const farmName = farms.find((f) => f.id === producerId)?.name ?? ''

  const load = useCallback(async () => {
    if (!producerId) return
    const [p, r] = await Promise.all([farmApi.people(producerId), farmApi.roles(producerId)])
    setPeople(p)
    setRoles(r)
  }, [producerId])
  useEffect(() => {
    load().catch(setError)
  }, [load])

  const errorText = (e: unknown) => {
    const key = `err_${e instanceof ApiError ? e.code : 'UNKNOWN'}`
    return key in messages[lang] ? t(key as Key) : t('err_UNKNOWN')
  }
  // Runs a change, shows its message, and reloads the lists (also after an error: someone else may have changed them).
  // A change to the signed-in person's own place in the farm reloads the app, so the menu and screens follow their
  // new permissions (they may no longer see this screen).
  const act = async (action: () => Promise<string | undefined>, own = false) => {
    setError(undefined)
    setToast(undefined)
    try {
      setToast(await action())
      setDialog(undefined)
      if (own) {
        window.location.assign('/farm-people')
        return
      }
    } catch (e) {
      setError(e)
      throw e
    } finally {
      await load().catch(setError)
    }
  }
  const permissionNames = (list: FarmPermission[]) => list.map((p) => t(`perm_${p}` as Key)).join(', ')

  const addPerson = (person: { name: string; email: string }, form: HTMLFormElement) => {
    const roleIds = checked(form, 'roleIds')
    return act(async () => {
      const added = await farmApi.addPerson(producerId, { ...person, roleIds })
      return t(added.invited ? 'invitedToast' : 'addedToast', { name: added.person.name })
    })
  }
  const isMe = (p: FarmPerson) => p.person.id === me.person.id
  const remove = (p: FarmPerson) =>
    void act(async () => {
      await farmApi.removePerson(producerId, p.id)
      return t('savedToast')
    }, isMe(p)).catch(() => {})
  const deleteRole = (r: FarmRole) =>
    void act(async () => {
      await farmApi.deleteRole(producerId, r.id)
      return t('savedToast')
    }).catch(() => {})

  return (
    <AppShell role="producer" active="farm-people" user={{ name: farmName || t('kicker'), detail: t('peopleTitle') }}>
      <PageHeader eyebrow={`${t('kicker')}${farmName ? ` · ${farmName}` : ''}`} title={t('peopleTitle')} />
      <div className="farm-stack">
        {farms.length > 1 && (
          <SelectField label={t('farm')} value={producerId} onChange={(e) => setProducerId(e.target.value)}>
            {farms.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
          </SelectField>
        )}

        <Card title={t('peopleCard')}>
          <p className="farm-hint">{t('peopleHint')}</p>
          <Table columns={[t('colName'), t('colEmail'), t('colRoles'), t('colPermissions'), '']}>
            {people.map((p) => (
              <tr key={p.id}>
                <td>{p.person.name}</td>
                <td>{p.person.email}</td>
                <td>{p.roles.map((r) => roleName(r.name, lang)).join(', ')}</td>
                <td>{permissionNames(p.permissions)}</td>
                <td>
                  <div className="farm-actions">
                    <Button variant="link" onClick={() => { setError(undefined); setDialog({ kind: 'roles', person: p }) }}>{t('changeRoles')}</Button>
                    <Button variant="link" onClick={() => { setError(undefined); setDialog({ kind: 'remove', person: p }) }}>{t('remove')}</Button>
                  </div>
                </td>
              </tr>
            ))}
          </Table>
        </Card>

        <Card title={t('addPersonTitle')}>
          <p className="farm-hint">{t('addPersonHint')}</p>
          <NamePersonForm
            nameLabel={t('personName')}
            emailLabel={t('personEmail')}
            submitLabel={t('addPerson')}
            extra={<RoleChecks roles={roles} legend={t('roles')} />}
            onSubmit={addPerson}
          />
        </Card>

        <Card title={t('rolesCard')} aside={<Button variant="secondary" onClick={() => { setError(undefined); setDialog({ kind: 'role' }) }}>{t('newRole')}</Button>}>
          <p className="farm-hint">{t('rolesHint')}</p>
          <Table columns={[t('roleName'), t('colPermissions'), t('colPeople'), '']} numeric={[2]}>
            {roles.map((r) => (
              <tr key={r.id}>
                <td>{roleName(r.name, lang)}</td>
                <td>{r.permissions.map((p) => <Badge key={p} tone="neutral">{t(`perm_${p}` as Key)}</Badge>)}</td>
                <td>{r.people}</td>
                <td>
                  <div className="farm-actions">
                    {r.name !== MANAGEMENT_ROLE && <Button variant="link" onClick={() => { setError(undefined); setDialog({ kind: 'role', role: r }) }}>{t('edit')}</Button>}
                    {r.people === 0 && r.name !== MANAGEMENT_ROLE && <Button variant="link" onClick={() => deleteRole(r)}>{t('delete')}</Button>}
                  </div>
                </td>
              </tr>
            ))}
          </Table>
        </Card>
      </div>

      {dialog?.kind === 'roles' && (
        <Modal title={t('rolesOf', { name: dialog.person.person.name })} closeLabel={t('close')} onClose={() => setDialog(undefined)}>
          <form
            className="ui-form"
            onSubmit={(e: FormEvent<HTMLFormElement>) => {
              e.preventDefault()
              const roleIds = checked(e.currentTarget, 'roleIds')
              void act(async () => {
                await farmApi.changePerson(producerId, dialog.person.id, roleIds)
                return t('savedToast')
              }, isMe(dialog.person)).catch(() => {})
            }}
          >
            <RoleChecks roles={roles} legend={t('roles')} chosen={dialog.person.roles.map((r) => r.id)} />
            {error !== undefined && <Notice tone="error">{errorText(error)}</Notice>}
            <div className="ui-actions">
              <Button type="button" variant="secondary" onClick={() => setDialog(undefined)}>{t('cancel')}</Button>
              <Button type="submit">{t('save')}</Button>
            </div>
          </form>
        </Modal>
      )}

      {dialog?.kind === 'remove' && (
        <Modal title={t('removeTitle', { name: dialog.person.person.name })} hint={t('removeConfirm')} closeLabel={t('close')} onClose={() => setDialog(undefined)}>
          {error !== undefined && <Notice tone="error">{errorText(error)}</Notice>}
          <div className="ui-actions">
            <Button type="button" variant="secondary" onClick={() => setDialog(undefined)}>{t('cancel')}</Button>
            <Button type="button" onClick={() => remove(dialog.person)}>{t('remove')}</Button>
          </div>
        </Modal>
      )}

      {dialog?.kind === 'role' && (
        <Modal title={t(dialog.role ? 'editRole' : 'newRole')} hint={t('rolesHint')} closeLabel={t('close')} onClose={() => setDialog(undefined)}>
          <form
            className="ui-form"
            onSubmit={(e: FormEvent<HTMLFormElement>) => {
              e.preventDefault()
              const form = e.currentTarget
              const role = {
                name: (form.elements.namedItem('name') as HTMLInputElement).value.trim(),
                permissions: checked(form, 'permissions') as FarmPermission[],
              }
              const id = dialog.role?.id
              // changing a role I have may change what I may do
              const mine = people.find(isMe)?.roles.some((r) => r.id === id) ?? false
              void act(async () => {
                await (id ? farmApi.changeRole(producerId, id, role) : farmApi.createRole(producerId, role))
                return t('savedToast')
              }, mine).catch(() => {})
            }}
          >
            <TextField label={t('roleName')} name="name" defaultValue={dialog.role?.name} required maxLength={60} />
            <fieldset className="farm-checks">
              <legend>{t('permissions')}</legend>
              {PERMISSIONS.map((p) => (
                <label key={p} className="farm-check">
                  <input type="checkbox" name="permissions" value={p} defaultChecked={dialog.role?.permissions.includes(p)} />
                  {t(`perm_${p}` as Key)}
                </label>
              ))}
            </fieldset>
            {error !== undefined && <Notice tone="error">{errorText(error)}</Notice>}
            <div className="ui-actions">
              <Button type="button" variant="secondary" onClick={() => setDialog(undefined)}>{t('cancel')}</Button>
              <Button type="submit">{t('save')}</Button>
            </div>
          </form>
        </Modal>
      )}
      {error !== undefined && !dialog ? <Toast tone="error" onClose={() => setError(undefined)}>{errorText(error)}</Toast>
        : toast && <Toast onClose={() => setToast(undefined)}>{toast}</Toast>}
    </AppShell>
  )
}

// The values of the ticked checkboxes called `name` in a form.
const checked = (form: HTMLFormElement, name: string) =>
  Array.from(form.querySelectorAll<HTMLInputElement>(`input[name="${name}"]:checked`)).map((i) => i.value)

function RoleChecks(props: { roles: FarmRole[]; legend: string; chosen?: string[] }) {
  const { lang } = useLanguage()
  return (
    <fieldset className="farm-checks">
      <legend>{props.legend}</legend>
      {props.roles.map((r) => (
        <label key={r.id} className="farm-check">
          <input type="checkbox" name="roleIds" value={r.id} defaultChecked={props.chosen?.includes(r.id)} />
          {roleName(r.name, lang)}
        </label>
      ))}
    </fieldset>
  )
}
