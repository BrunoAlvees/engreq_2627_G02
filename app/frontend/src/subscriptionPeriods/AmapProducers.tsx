import { type FormEvent, useCallback, useEffect, useState } from 'react'
import { useT } from '../i18n/language.ts'
import { Badge, Button, Card, SelectField, Table, TextField } from '../ui'
import { type AmapSupplier, api, type Producer } from './api.ts'
import { messages } from './messages.ts'

// Proposal P6, finding F1 of the persona walkthrough (docs/tp2/PersonaTestSprint1EN.md): the AMAP Manager says
// which farms supply the AMAP, whether each is active, and the farm's contact email used to notify it (US2).
// Until authentication exists (T6) the farm's email is set here; later the farm keeps its own contacts.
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
      if (contact !== null) await api.setProducerEmail(producerId, contact)
      await api.setSupplier(amapId, producerId, true)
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
        <Table columns={[t('colProducer'), t('colEmail'), t('colState'), '']}>
          {suppliers.map(({ producer, active }) => (
            <tr key={producer.id}>
              <td>
                <strong>{producer.name}</strong>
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
                {!producer.email && <span className="periods-failed">{t('noEmailYet')}</span>}
                {saved === producer.id && <span className="periods-saved">{t('saved')}</span>}
              </td>
              <td>{active ? <Badge tone="success">{t('active')}</Badge> : <Badge tone="neutral">{t('inactive')}</Badge>}</td>
              <td>
                <Button variant="link" onClick={() => act(producer.id, () => api.setSupplier(amapId, producer.id, !active))}>
                  {active ? t('deactivate') : t('activate')}
                </Button>
              </td>
            </tr>
          ))}
        </Table>
      )}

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
    </Card>
  )
}
