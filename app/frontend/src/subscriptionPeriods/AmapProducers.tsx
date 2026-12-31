import { type FormEvent, useCallback, useEffect, useState } from 'react'
import { useT } from '../i18n/language.ts'
import { Badge, Button, Card, SelectField, Table, TextField } from '../ui'
import { addSupplier } from './addSupplier.ts'
import { type AmapSupplier, api, type Producer, type SupplyStatus } from './api.ts'
import { messages } from './messages.ts'
import RejectModal from './RejectModal.tsx'

// Proposal P6, finding F1 of the persona walkthrough (docs/tp2/PersonaTestSprint1EN.md): the AMAP Manager says
// which farms supply the AMAP, whether each is active, and the farm's contact email used to notify it (US2).
// The manager may set the farm's contact email here; the farm's people with MEMBERS keep it too.
// Task T7 (FR-08, AC13, AC14): the manager invites a farm (it supplies only after it accepts on its own screen), and
// answers the applications of farms (accept or reject), reading what each produces and how.
export default function AmapProducers(props: {
  amapId: string
  // Both stable (state setters of the page), so loading runs only when the AMAP changes.
  onError: (error: unknown) => void
  onChange: (suppliers: AmapSupplier[]) => void
}) {
  const t = useT(messages)
  const { amapId, onError, onChange } = props
  const [suppliers, setSuppliers] = useState<AmapSupplier[]>([])
  const [producers, setProducers] = useState<Producer[]>([])
  const [saved, setSaved] = useState('')
  const [rejecting, setRejecting] = useState<Producer>()

  const load = useCallback(async () => {
    const [list, all] = await Promise.all([api.suppliers(amapId), api.producers()])
    setSuppliers(list)
    setProducers(all)
    onChange(list)
  }, [amapId, onChange])

  useEffect(() => {
    load().catch(onError)
  }, [load, onError])

  // Runs an action, reloads this section, and shows "Saved." next to what changed.
  const act = async (id: string, action: () => Promise<unknown>) => {
    try {
      onError(undefined)
      setSaved('')
      await action()
      await load()
      setSaved(id)
    } catch (e) {
      onError(e)
      await load().catch(() => {}) // T7: the farm may have answered meanwhile (409): show the list as it is now
    }
  }

  const email = (value: string) => (value.trim() === '' ? null : value.trim())
  const field = (form: HTMLFormElement, name: string) => (form.elements.namedItem(name) as HTMLInputElement).value

  const onAdd = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = e.currentTarget
    const producerId = field(form, 'producer')
    const contact = email(field(form, 'email'))
    void act('add', async () => {
      await addSupplier(api, amapId, producerId, contact)
      form.reset()
    })
  }
  const onEmail = (e: FormEvent<HTMLFormElement>, producerId: string) => {
    e.preventDefault()
    const value = email(field(e.currentTarget, 'email'))
    void act(producerId, () => api.setProducerEmail(producerId, value))
  }

  const linked = new Set(suppliers.map((s) => s.producer.id))
  const available = producers.filter((p) => !linked.has(p.id))

  return (
    <Card title={t('producersTitle')}>
      <p className="periods-hint">{t('producersHint')}</p>
      {suppliers.length === 0 ? (
        <p className="periods-hint">{t('noSuppliers')}</p>
      ) : (
        <Table stack columns={[t('colProducer'), t('colEmail'), t('colState'), '']}>
          {suppliers.map(({ producer, status, application, peopleWithAccount, rejectionReason }) => (
            <tr key={producer.id}>
              <td>
                <strong>{producer.name}</strong>
                {application && status === 'APPLIED' && (
                  <p className="periods-hint" aria-label={t('applicationOf', { name: producer.name })}>
                    {application}
                  </p>
                )}
                {status === 'REJECTED' && rejectionReason && <p className="periods-hint">{t('rejectionWhy', { reason: rejectionReason })}</p>}
              </td>
              <td>
                <form className="periods-inline" onSubmit={(e) => onEmail(e, producer.id)}>
                  <input
                    className="ui-input"
                    aria-label={t('emailOf', { name: producer.name })}
                    type="email"
                    name="email"
                    defaultValue={producer.email ?? ''}
                    key={producer.email ?? ''}
                    placeholder="quinta@exemplo.pt"
                  />
                  <Button variant="secondary">{t('saveEmail')}</Button>
                </form>
                {!producer.email && (peopleWithAccount
                  ? <span className="periods-saved">{t('onlyPeople')}</span>
                  : <span className="periods-failed">{t('noEmailYet')}</span>)}
                {saved === producer.id && <span className="periods-saved">{t('saved')}</span>}
              </td>
              <td>
                <StatusBadge status={status} />
              </td>
              <td>
                {status === 'APPLIED' && (
                  <>
                    <Button variant="link" onClick={() => act(producer.id, () => api.setSupplier(amapId, producer.id, 'ACTIVE'))}>
                      {t('approve')}
                    </Button>{' '}
                    <Button variant="link" onClick={() => setRejecting(producer)}>
                      {t('reject')}
                    </Button>
                  </>
                )}
                {status === 'INVITED' && (
                  <Button variant="link" onClick={() => act(producer.id, () => api.removeSupplier(amapId, producer.id))}>
                    {t('withdrawInvite')}
                  </Button>
                )}
                {status === 'REJECTED' && (
                  <Button variant="link" onClick={() => act(producer.id, () => api.setSupplier(amapId, producer.id, 'INVITED'))}>
                    {t('inviteAgain')}
                  </Button>
                )}
                {(status === 'ACTIVE' || status === 'INACTIVE') && (
                  <Button
                    variant="link"
                    onClick={() => act(producer.id, () => api.setSupplier(amapId, producer.id, status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE'))}
                  >
                    {status === 'ACTIVE' ? t('deactivate') : t('activate')}
                  </Button>
                )}
              </td>
            </tr>
          ))}
        </Table>
      )}

      {suppliers.some((s) => s.status === 'INVITED') && <p className="periods-hint">{t('invitedHint')}</p>}
      {available.length === 0 ? (
        producers.length > 0 && <p className="periods-hint">{t('allLinked')}</p>
      ) : (
        <form className="periods-inline periods-add-producer" onSubmit={onAdd}>
          <SelectField label={t('producer')} name="producer" required defaultValue="">
            <option value="" disabled>
              {t('chooseProducer')}
            </option>
            {available.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </SelectField>
          <TextField label={t('emailOptional')} type="email" name="email" placeholder="quinta@exemplo.pt" />
          <Button variant="secondary">{t('addProducer')}</Button>
          {saved === 'add' && <span className="periods-saved">{t('saved')}</span>}
        </form>
      )}
      {rejecting && (
        <RejectModal name={rejecting.name} onClose={() => setRejecting(undefined)}
          onReject={(reason) => { setRejecting(undefined); void act(rejecting.id, () => api.rejectSupplier(amapId, rejecting.id, reason)) }} />
      )}
    </Card>
  )
}

function StatusBadge({ status }: { status: SupplyStatus }) {
  const t = useT(messages)
  if (status === 'ACTIVE') return <Badge tone="success">{t('active')}</Badge>
  if (status === 'APPLIED') return <Badge tone="warning">{t('applied')}</Badge>
  if (status === 'INVITED') return <Badge tone="warning">{t('invited')}</Badge>
  if (status === 'REJECTED') return <Badge tone="neutral">{t('rejected')}</Badge>
  return <Badge tone="neutral">{t('inactive')}</Badge>
}
