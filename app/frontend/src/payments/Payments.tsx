import { useEffect, useState } from 'react'
import { useLanguage, useT } from '../i18n/language.ts'
import LanguageSwitch from '../i18n/LanguageSwitch.tsx'
import { useSession } from '../session/SessionContext.ts'
import { ApiError } from '../shared/apiError.ts'
import { type AMAP, api, periodName, type SubscriptionPeriod } from '../subscriptionPeriods/api.ts'
import { AppShell, Badge, Button, Card, Modal, Notice, PageHeader, SelectField, Table, Tabs, TextField, formatDate, formatMoney } from '../ui'
import { paymentsApi, type RecordMethod, type SubscriptionPayments } from './api.ts'
import { type Key, messages } from './messages.ts'
import './payments.css'

// US4 payments for the AMAP management (Bruno, 10/12), look of mockup D08 ("Membros · pagamentos"): every
// subscription of an open period with who has paid, what is to pay by which date and who is late, following the
// payment option each co-producer chose; and recording a payment made to the farm outside the app.
const METHODS: RecordMethod[] = ['CASH', 'MB_WAY', 'BANK_TRANSFER']
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Lisbon' }).format(new Date())

export default function Payments() {
  const { lang } = useLanguage()
  const t = useT(messages)
  const me = useSession()
  const [allAmaps, setAmaps] = useState<AMAP[]>([])
  const amaps = allAmaps.filter((a) => me.managedAmaps.some((m) => m.id === a.id))
  const [amapId, setAmapId] = useState(() => (me.managedAmaps.length === 1 ? me.managedAmaps[0].id : ''))
  const [periods, setPeriods] = useState<SubscriptionPeriod[]>([])
  const [periodId, setPeriodId] = useState('')
  const [rows, setRows] = useState<{ periodId: string; list: SubscriptionPayments[] }>()
  const [filter, setFilter] = useState<'all' | 'late'>('all')
  const [open, setOpen] = useState<SubscriptionPayments>()
  const [toast, setToast] = useState<string>()
  const [error, setError] = useState<unknown>()

  useEffect(() => {
    let current = true
    Promise.all([api.amaps(), amapId ? api.periods(amapId) : Promise.resolve([])])
      .then(([a, p]) => {
        if (!current) return
        setAmaps(a)
        const openPeriods = p.filter((x) => x.status === 'OPEN')
        setPeriods(openPeriods)
        setPeriodId((chosen) => (openPeriods.some((x) => x.id === chosen) ? chosen : openPeriods.at(-1)?.id ?? ''))
      })
      .catch(setError)
    return () => { current = false }
  }, [amapId])

  // A list that loads clears the error of an earlier failed load.
  const load = (id: string) => paymentsApi.list(id).then((list) => { setRows({ periodId: id, list }); setError(undefined) })
  useEffect(() => {
    if (periodId) load(periodId).catch(setError)
  }, [periodId])

  const errorText = (e: unknown) => {
    const key = `err_${e instanceof ApiError ? e.code : 'UNKNOWN'}`
    return key in messages[lang] ? t(key as Key) : t('err_UNKNOWN')
  }

  const list = rows?.periodId === periodId ? rows.list : undefined
  const late = list?.filter((s) => s.payment.overdue.cents > 0) ?? []
  const shown = filter === 'late' ? late : list ?? []
  const lateTotal = late.reduce((sum, s) => sum + s.payment.overdue.cents, 0)
  const toRecord = (s: SubscriptionPayments) => s.payment.remaining.cents - s.payment.pending.cents > 0

  const status = (s: SubscriptionPayments) => {
    const p = s.payment
    if (p.remaining.cents <= 0) return <Badge tone="success">{t('statusPaid')}</Badge>
    if (p.overdue.cents > 0) return <Badge tone="warning">{t('statusLate', { value: formatMoney(p.overdue.cents) })}</Badge>
    if (p.nextDueDate) return <Badge>{t('statusDue', { date: formatDate(p.nextDueDate) })}</Badge>
    return <Badge>{t('statusPending')}</Badge>
  }

  return (
    <AppShell role="manager" active="payments" user={{ name: me.person.name, detail: t('manager') }}>
      <PageHeader eyebrow={t('kicker')} title={t('title')} actions={<LanguageSwitch />} />
      <div className="pay-stack">
        {error !== undefined && <Notice tone="error">{errorText(error)}</Notice>}
        <div className="pay-filters">
          {amaps.length > 1 && (
            <SelectField label={t('amap')} value={amapId} onChange={(e) => setAmapId(e.target.value)}>
              <option value="">{t('chooseAmap')}</option>
              {amaps.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </SelectField>
          )}
          {periods.length > 1 && (
            <SelectField label={t('period')} value={periodId} onChange={(e) => setPeriodId(e.target.value)}>
              {periods.map((p) => <option key={p.id} value={p.id}>{periodName(p.start, p.end, lang)}</option>)}
            </SelectField>
          )}
        </div>
        {amapId && periods.length === 0 && <Notice>{t('noPeriod')}</Notice>}
        {list && (
          <>
            <p className="pay-hint">{t('intro')}</p>
            {lateTotal > 0 && (
              <Card highlight>
                <div className="pay-foot"><strong>{t('lateTotal')}</strong><span className="pay-total">{formatMoney(lateTotal)}</span></div>
              </Card>
            )}
            <Card
              title={periods.length === 1 ? periodName(periods[0].start, periods[0].end, lang) : undefined}
              aside={<Tabs value={filter} onChange={setFilter}
                options={[{ value: 'all', label: t('all', { n: list.length }) }, { value: 'late', label: t('late', { n: late.length }) }]} />}>
              {shown.length === 0 ? (
                <p className="pay-hint">{filter === 'late' ? t('noneLate') : t('none')}</p>
              ) : (
                <Table numeric={[2, 3]} columns={[t('colCoProducer'), t('colFarm'), t('colTotal'), t('colPaid'), t('colStatus'), '']}>
                  {shown.map((s) => (
                    <tr key={s.id}>
                      <td><strong>{s.coProducer.name}</strong></td>
                      <td>{s.producer.name}</td>
                      <td className="pay-num">{formatMoney(s.payment.total.cents)}</td>
                      <td className="pay-num">{formatMoney(s.payment.paid.cents)}</td>
                      <td>{status(s)}</td>
                      <td className="pay-action">
                        <Button variant="link" onClick={() => setOpen(s)}>{toRecord(s) ? t('record') : t('details')}</Button>
                      </td>
                    </tr>
                  ))}
                </Table>
              )}
            </Card>
          </>
        )}
      </div>

      {open && list && (
        <RecordPayment s={open} periodId={periodId} errorText={errorText} canRecord={toRecord(open)}
          onClose={() => setOpen(undefined)}
          onRecorded={async (cents) => {
            setOpen(undefined)
            setToast(t('recorded', { value: formatMoney(cents) }))
            await load(periodId).catch(setError)
          }} />
      )}
      {toast && (
        <div className="pay-toast">
          <Notice>
            <span>{toast}</span>
            <Button variant="link" aria-label={t('close')} onClick={() => setToast(undefined)}>×</Button>
          </Notice>
        </div>
      )}
    </AppShell>
  )
}

// The payments of one subscription and the form to record one made outside the app.
function RecordPayment(props: {
  s: SubscriptionPayments
  periodId: string
  canRecord: boolean
  errorText: (e: unknown) => string
  onClose: () => void
  onRecorded: (cents: number) => Promise<void>
}) {
  const t = useT(messages)
  const { s } = props
  const left = s.payment.remaining.cents - s.payment.pending.cents
  const suggested = Math.min(left, Math.max(s.payment.overdue.cents, s.payment.dueNow.cents))
  const { lang } = useLanguage()
  const [amount, setAmount] = useState(() => (suggested / 100).toFixed(2).replace('.', lang === 'pt' ? ',' : '.'))
  const [method, setMethod] = useState<RecordMethod>('CASH')
  const [paidOn, setPaidOn] = useState(today())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()

  const save = async () => {
    const cents = Math.round(Number(amount.replace(',', '.')) * 100)
    try {
      setBusy(true)
      setError(undefined)
      await paymentsApi.record(props.periodId, s.id, { amount: { cents: Number.isFinite(cents) ? cents : 0 }, method, paidOn })
      await props.onRecorded(cents)
    } catch (e) {
      setError(props.errorText(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal title={t('recordTitle', { name: s.coProducer.name, farm: s.producer.name })}
      hint={props.canRecord ? t('recordHint') : undefined} closeLabel={t('close')} onClose={props.onClose}>
      <div className="pay-modal">
        <section>
          <h3>{t('history')}</h3>
          {s.payments.length === 0 ? <p className="pay-hint">{t('noHistory')}</p> : (
            <ul className="pay-history">
              {s.payments.map((p) => (
                <li key={p.id}>
                  <span>{formatDate(p.paidAt)}</span>
                  <span>{t(`method_${p.method}`)}</span>
                  <strong className="pay-num">{formatMoney(p.amount.cents)}</strong>
                  {p.status === 'PENDING' && <Badge tone="warning">{t('statusPending')}</Badge>}
                </li>
              ))}
            </ul>
          )}
          {left > 0 && <p className="pay-left">{t('stillToPay', { value: formatMoney(left) })}</p>}
        </section>
        {props.canRecord && (
          <form className="pay-form" onSubmit={(e) => { e.preventDefault(); save() }}>
            <TextField label={t('amount')} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} required />
            <SelectField label={t('method')} value={method} onChange={(e) => setMethod(e.target.value as RecordMethod)}>
              {METHODS.map((m) => <option key={m} value={m}>{t(`method_${m}`)}</option>)}
            </SelectField>
            <TextField label={t('paidOn')} type="date" max={today()} value={paidOn} onChange={(e) => setPaidOn(e.target.value)} required />
            {error && <Notice tone="error">{error}</Notice>}
            <div className="pay-buttons">
              <Button type="button" variant="secondary" onClick={props.onClose}>{t('cancel')}</Button>
              <Button type="submit" disabled={busy}>{t('save')}</Button>
            </div>
          </form>
        )}
      </div>
    </Modal>
  )
}
