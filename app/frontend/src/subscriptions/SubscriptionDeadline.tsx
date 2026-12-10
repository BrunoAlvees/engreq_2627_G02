// FR-17 (Bruno, 10/12; domain model D17): the AMAP management sets the period's subscription deadline, the last day
// co-producers can subscribe, change or cancel (US4), so the producers know what to harvest. Shown on the US2 screen.
import { type FormEvent, useState } from 'react'
import { useT } from '../i18n/language.ts'
import { ApiError } from '../shared/apiError.ts'
import { Button, formatDate, Notice, TextField } from '../ui'
import { subscriptionsApi } from './api.ts'
import './subscriptions.css'

const messages = {
  pt: {
    title: 'Data-limite das subscrições',
    none: 'Sem data-limite: cada coprodutor pode alterar até à véspera da sua primeira entrega.',
    current: 'Os coprodutores podem subscrever, alterar ou anular até {date} (inclusive). Depois, os produtores sabem o que colher.',
    date: 'Data-limite',
    save: 'Guardar data-limite',
    remove: 'Tirar data-limite',
    saved: 'Data-limite guardada.',
    err_DEADLINE_AFTER_FIRST_DELIVERY: 'A data-limite tem de ser antes da primeira entrega ({date}).',
    err_UNKNOWN: 'Não foi possível guardar. Tente de novo.',
  },
  en: {
    title: 'Subscription deadline',
    none: 'No deadline: each co-producer can change until the day before their first delivery.',
    current: 'Co-producers can subscribe, change or cancel until {date} (inclusive). After that, the producers know what to harvest.',
    date: 'Deadline',
    save: 'Save deadline',
    remove: 'Remove deadline',
    saved: 'Deadline saved.',
    err_DEADLINE_AFTER_FIRST_DELIVERY: 'The deadline must be before the first delivery ({date}).',
    err_UNKNOWN: 'Could not save. Please try again.',
  },
}

export default function SubscriptionDeadline(props: { periodId: string; firstDelivery?: string; deadline?: string | null; onSaved: () => Promise<void> }) {
  const t = useT(messages)
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  const first = props.firstDelivery?.slice(0, 10)
  // The day before the first delivery is the latest the field allows.
  const max = first ? new Date(Date.parse(first) - 86_400_000).toISOString().slice(0, 10) : undefined

  const save = async (date: string | null) => {
    setError('')
    setInfo('')
    try {
      await subscriptionsApi.setDeadline(props.periodId, date)
      await props.onSaved()
      setInfo(t('saved'))
    } catch (e) {
      setError(e instanceof ApiError && e.code === 'DEADLINE_AFTER_FIRST_DELIVERY'
        ? t('err_DEADLINE_AFTER_FIRST_DELIVERY', { date: first ? formatDate(first) : '' }) : t('err_UNKNOWN'))
    }
  }
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const date = String(new FormData(e.currentTarget).get('deadline') ?? '')
    if (date) void save(date)
  }

  return (
    <div className="ui-form sub-deadline">
      <h3>{t('title')}</h3>
      <p className="periods-hint">{props.deadline ? t('current', { date: formatDate(props.deadline) }) : t('none')}</p>
      <form className="periods-inline" onSubmit={onSubmit}>
        <TextField key={props.deadline ?? ''} label={t('date')} type="date" name="deadline" max={max}
          defaultValue={props.deadline ?? ''} required />
        <Button variant="secondary">{t('save')}</Button>
        {props.deadline && <Button type="button" variant="link" onClick={() => void save(null)}>{t('remove')}</Button>}
      </form>
      {error && <Notice tone="error">{error}</Notice>}
      {info && <Notice>{info}</Notice>}
    </div>
  )
}
