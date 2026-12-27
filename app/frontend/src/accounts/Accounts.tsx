import { useEffect, useRef, useState } from 'react'
import { locale, useLanguage, useT } from '../i18n/language.ts'
import LanguageSwitch from '../i18n/LanguageSwitch.tsx'
import { type AMAP, api, periodName, type SubscriptionPeriod } from '../subscriptionPeriods/api.ts'
import { useSession } from '../session/SessionContext.ts'
import { ApiError } from '../shared/apiError.ts'
import { AppShell, Badge, Button, Card, Modal, Notice, PageHeader, SelectField, Table, TextField, formatDate, formatMoney } from '../ui'
import { parseCents, paymentsSaved, suggestedAmount } from './aggregation.ts'
import { type AccountStatement, type AMAPPayment, type AMAPPaymentMethod, accountsApi, type PeriodStatements } from './api.ts'
import { type Key, messages } from './messages.ts'
import './accounts.css'

// US5: the AMAP Manager triggers the calculation of the amounts to pay (co-producers) and to receive (producers)
// of a subscription period, with the balances carried over from the previous period.
// Built with the base components in src/ui; look of the TP1 mockups D08 (payments table) and D12 (per co-producer).
// Content from the domain model (AccountStatement). T6: only the AMAPs the signed-in person manages.
// Sprint 2 (account aggregation, brief v2): the manager records a payment from a co-producer to the AMAP or from
// the AMAP to a producer on each row (AC12), sees the AMAP's own account (AC13) and how many payments the period
// needs with and without aggregation (AC14).
const METHODS: AMAPPaymentMethod[] = ['BANK_TRANSFER', 'MB_WAY', 'CASH']
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Lisbon' }).format(new Date())

export default function Accounts() {
  const { lang } = useLanguage()
  const t = useT(messages)
  const me = useSession()
  const params = new URLSearchParams(location.search)
  const [allAmaps, setAmaps] = useState<AMAP[]>([])
  const amaps = allAmaps.filter((a) => me.managedAmaps.some((m) => m.id === a.id))
  // ?amap=<id> opens an AMAP directly; a manager of one AMAP goes straight to it.
  const [amapId, setAmapId] = useState(
    () => params.get('amap') ?? (me.managedAmaps.length === 1 ? me.managedAmaps[0].id : ''),
  )
  const [periods, setPeriods] = useState<SubscriptionPeriod[]>([])
  const [periodId, setPeriodId] = useState(() => params.get('period') ?? '')
  const [loaded, setLoaded] = useState<PeriodStatements>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>()
  const [payments, setPayments] = useState<{ periodId: string; list: AMAPPayment[] }>()
  const [recording, setRecording] = useState<AccountStatement>()
  const [toast, setToast] = useState<{ periodId: string; text: string }>()
  // The period on screen now, read after an await (the manager may have chosen another one meanwhile).
  const shown = useRef(periodId)
  useEffect(() => {
    shown.current = periodId
  }, [periodId])

  // Only open periods can be calculated (a draft has no subscriptions yet).
  useEffect(() => {
    let current = true
    Promise.all([api.amaps(), amapId ? api.periods(amapId) : Promise.resolve([])])
      .then(([a, p]) => {
        if (!current) return
        setAmaps(a)
        const open = p.filter((x) => x.status === 'OPEN')
        setPeriods(open)
        // The latest open period is chosen when none is (as on the KPI screen).
        if (open.length > 0) setPeriodId((chosen) => (open.some((x) => x.id === chosen) ? chosen : open[open.length - 1].id))
      })
      .catch(setError)
    return () => { current = false }
  }, [amapId])

  // A slow answer for a period chosen before is ignored, so the tables always belong to the chosen period.
  useEffect(() => {
    let current = true
    if (periodId) {
      Promise.all([accountsApi.statements(periodId), accountsApi.amapPayments(periodId)])
        .then(([d, list]) => {
          if (!current) return
          setLoaded(d)
          setPayments({ periodId, list })
        })
        .catch((e) => { if (current) setError(e) })
    }
    return () => { current = false }
  }, [periodId])

  const onCalculate = async () => {
    if (data?.calculatedAt && !confirm(t('confirmRecalculate'))) return
    const chosen = periodId
    try {
      setBusy(true)
      setError(undefined)
      const result = await accountsApi.calculate(chosen)
      if (result.periodId === chosen) setLoaded(result)
    } catch (e) {
      setError(e)
    } finally {
      setBusy(false)
    }
  }

  // AC12: after a payment through the AMAP is recorded, the window closes and the period is recalculated so the
  // tables show it. If the recalculation fails, the page says the payment is saved (so it is not recorded twice).
  const onRecorded = async (chosen: string) => {
    setRecording(undefined)
    try {
      setBusy(true)
      const [result, list] = await Promise.all([accountsApi.calculate(chosen), accountsApi.amapPayments(chosen)])
      if (shown.current !== chosen) return
      setLoaded(result)
      setPayments({ periodId: chosen, list })
      setToast({ periodId: chosen, text: t('recorded') })
    } catch (e) {
      if (shown.current === chosen) setError(new SavedButNotRecalculated(e))
    } finally {
      setBusy(false)
    }
  }

  const errorText = (e: unknown): string => {
    if (e instanceof SavedButNotRecalculated) return `${t('savedNotRecalculated')} ${errorText(e.cause)}`
    const key = `err_${e instanceof ApiError ? e.code : 'UNKNOWN'}`
    return key in messages[lang] ? t(key as Key) : t('err_UNKNOWN')
  }

  const amapName = amaps.find((a) => a.id === amapId)?.name ?? ''
  const period = periods.find((p) => p.id === periodId)
  // Statements shown only when they belong to the chosen period (never another period's, while loading).
  const data = loaded?.periodId === periodId ? loaded : undefined

  // Positive balance: still to pay / to receive; zero: settled; negative: the co-producer paid more than due
  // (credit) or the producer received more than due.
  const status = (s: AccountStatement) => {
    if (s.balance.cents > 0) return <Badge tone="warning">{s.holder.kind === 'PRODUCER' ? t('toReceive') : t('toPay')}</Badge>
    if (s.balance.cents === 0) return <Badge tone="success">{t('settled')}</Badge>
    return <Badge tone="neutral">{s.holder.kind === 'PRODUCER' ? t('overpaid') : t('credit')}</Badge>
  }

  const statementTable = (title: string, holderCol: string, paidCol: string, rows: AccountStatement[]) => {
    const sum = (pick: (s: AccountStatement) => number) => rows.reduce((total, s) => total + pick(s), 0)
    return (
      <Card title={title}>
        {rows.length === 0 ? (
          <p className="accounts-hint">{t('none')}</p>
        ) : (
          <Table numeric={[1, 2, 3, 4]} columns={[holderCol, t('colPrevious'), t('colPeriod'), paidCol, t('colBalance'), t('colStatus'), t('colActions')]}>
            {rows.map((s) => (
              <tr key={s.id}>
                <td><strong>{s.holder.name}</strong></td>
                <td className="accounts-num">{formatMoney(s.previousBalance.cents)}</td>
                <td className="accounts-num">{formatMoney(s.periodAmount.cents)}</td>
                <td className="accounts-num">{formatMoney(s.payments.cents)}</td>
                <td className="accounts-num"><strong>{formatMoney(s.balance.cents)}</strong></td>
                <td>{status(s)}</td>
                <td>
                  <Button variant="secondary" onClick={() => setRecording(s)}>
                    {s.holder.kind === 'PRODUCER' ? t('recordFromAmap') : t('recordToAmap')}
                  </Button>
                </td>
              </tr>
            ))}
            <tr className="accounts-total">
              <td>{t('total')}</td>
              <td className="accounts-num">{formatMoney(sum((s) => s.previousBalance.cents))}</td>
              <td className="accounts-num">{formatMoney(sum((s) => s.periodAmount.cents))}</td>
              <td className="accounts-num">{formatMoney(sum((s) => s.payments.cents))}</td>
              <td className="accounts-num">{formatMoney(sum((s) => s.balance.cents))}</td>
              <td />
              <td />
            </tr>
          </Table>
        )}
      </Card>
    )
  }

  const calculatedAt = data?.calculatedAt ? new Date(data.calculatedAt) : undefined
  const noStatements = !!data && data.coProducers.length === 0 && data.producers.length === 0
  // Summary: what is still to be paid / received (positive balances only; a credit is not money owed).
  const owed = (rows: AccountStatement[]) => rows.filter((s) => s.balance.cents > 0)
  const owedSum = (rows: AccountStatement[]) => owed(rows).reduce((sum, s) => sum + s.balance.cents, 0)
  const periodPayments = payments?.periodId === periodId ? payments.list : []
  // The AMAP's account is shown once it is used (each AMAP chooses whether to pay through it, Q-US5-2).
  const amapUsed = !!data?.amap && (periodPayments.length > 0 ||
    [data.amap.previousBalance, data.amap.periodAmount, data.amap.payments, data.amap.balance].some((m) => m.cents !== 0))

  return (
    <AppShell role="manager" active="accounts" user={{ name: t('manager'), detail: amapName || '—' }}>
      <PageHeader eyebrow={`${t('kicker')}${amapName ? ` · ${amapName}` : ''}`} title={t('title')} actions={<LanguageSwitch />} />

      {toast?.periodId === periodId && (
        <div className="accounts-toast">
          <Notice>
            <span>{toast.text}</span>
            <Button variant="link" aria-label={t('closeMessage')} onClick={() => setToast(undefined)}>×</Button>
          </Notice>
        </div>
      )}

      {error !== undefined && (
        <div className="accounts-toast">
          <Notice tone="error">
            <span>{errorText(error)}</span>
            <Button variant="link" aria-label={t('closeMessage')} onClick={() => setError(undefined)}>×</Button>
          </Notice>
        </div>
      )}

      <div className="accounts-stack">
        <Card>
          <div className="accounts-pick">
            {/* The AMAP is only chosen by someone who manages more than one. */}
            {amaps.length > 1 && (
              <SelectField label={t('amap')} value={amapId} onChange={(e) => { setAmapId(e.target.value); setPeriodId('') }}>
                <option value="">{t('chooseAmap')}</option>
                {amaps.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </SelectField>
            )}
            <SelectField label={t('period')} value={periodId} disabled={!amapId} onChange={(e) => setPeriodId(e.target.value)}>
              <option value="">{t('choosePeriod')}</option>
              {periods.map((p) => (
                <option key={p.id} value={p.id}>
                  {periodName(p.start, p.end, lang)}
                </option>
              ))}
            </SelectField>
          </div>
        </Card>

        {period && data && !calculatedAt && (
          <Card highlight>
            <div className="accounts-state">
              <div>
                <h2>{t('notCalculatedTitle')}</h2>
                <p>{t('notCalculated')}</p>
              </div>
              <Button onClick={onCalculate} disabled={busy}>{t('calculate')}</Button>
            </div>
          </Card>
        )}

        {period && data && calculatedAt && (
          <>
            <div className="accounts-state">
              <Badge tone="success">
                {t('calculatedAt', {
                  date: calculatedAt.toLocaleDateString(locale(lang), { day: '2-digit', month: '2-digit', year: 'numeric' }),
                  time: calculatedAt.toLocaleTimeString(locale(lang), { hour: '2-digit', minute: '2-digit' }),
                })}
              </Badge>
              <Button variant="secondary" onClick={onCalculate} disabled={busy}>{t('recalculate')}</Button>
            </div>

            {/* Remove the empty state's US4 sentence when US4 (subscriptions) is in main and feeds the calculation. */}
            {noStatements ? (
              <Notice>{t('noSubscriptions')}</Notice>
            ) : (
              <>
                <div className="accounts-tiles">
                  <Card>
                    <div className="accounts-tile">
                      <span>{t('tileCoProducers')}</span>
                      <strong>{formatMoney(owedSum(data.coProducers))}</strong>
                      <small>{t('tileCoProducersHint', { n: owed(data.coProducers).length, total: data.coProducers.length })}</small>
                    </div>
                  </Card>
                  <Card>
                    <div className="accounts-tile">
                      <span>{t('tileProducers')}</span>
                      <strong>{formatMoney(owedSum(data.producers))}</strong>
                      <small>{t('tileProducersHint', { n: owed(data.producers).length, total: data.producers.length })}</small>
                    </div>
                  </Card>
                </div>
                {statementTable(t('coProducers'), t('colCoProducer'), t('colPaid'), data.coProducers)}
                {statementTable(t('producers'), t('colProducer'), t('colReceived'), data.producers)}
                <Card title={t('amapAccount')}>
                    <p className="accounts-hint">{t('amapAccountHint')}</p>
                    {amapUsed && data.amap && (
                      <Table numeric={[0, 1, 2, 3]} columns={[t('colPrevious'), t('colCollected'), t('colPaidToProducers'), t('colHeld')]}>
                        <tr>
                          <td className="accounts-num">{formatMoney(data.amap.previousBalance.cents)}</td>
                          <td className="accounts-num">{formatMoney(data.amap.periodAmount.cents)}</td>
                          <td className="accounts-num">{formatMoney(data.amap.payments.cents)}</td>
                          <td className="accounts-num"><strong>{formatMoney(data.amap.balance.cents)}</strong></td>
                        </tr>
                      </Table>
                    )}
                    <div className="accounts-counts">
                      <strong>{t('paymentCounts')}:</strong>
                      <Badge tone="success">{t('paymentCountsWith', { n: data.paymentCounts.withAggregation })}</Badge>
                      <Badge tone="neutral">{t('paymentCountsWithout', { n: data.paymentCounts.withoutAggregation })}</Badge>
                      {paymentsSaved(data.paymentCounts) > 0 && (
                        <span className="accounts-hint">{t('paymentCountsSaved', { n: paymentsSaved(data.paymentCounts) })}</span>
                      )}
                    </div>
                    <h3 className="accounts-sub">{t('amapPayments')}</h3>
                    {periodPayments.length === 0 ? (
                      <p className="accounts-hint">{t('noAmapPayments')}</p>
                    ) : (
                      <ul className="accounts-payments">
                        {periodPayments.map((p) => (
                          <li key={p.id}>
                            <span>{formatDate(p.paidAt)}</span>
                            <span>{p.holder.kind === 'PRODUCER' ? t('paidByAmap', { name: p.holder.name }) : t('paidToAmap', { name: p.holder.name })}</span>
                            <span>{t(`method_${p.method}`)}</span>
                            <strong className="accounts-num">{formatMoney(p.amount.cents)}</strong>
                          </li>
                        ))}
                      </ul>
                    )}
                </Card>
              </>
            )}
          </>
        )}

        {recording && period && (
          <RecordPayment
            key={recording.id}
            statement={recording}
            periodId={period.id}
            errorText={errorText}
            onClose={() => setRecording(undefined)}
            onRecorded={() => onRecorded(period.id)}
          />
        )}

        {period && data && (
          <details className="accounts-how">
            <summary>{t('how')}</summary>
            <p>{t('rule')}</p>
          </details>
        )}
      </div>
    </AppShell>
  )
}

// A payment was saved but the recalculation after it failed: the message says so, with the reason.
class SavedButNotRecalculated extends Error {
  constructor(cause: unknown) {
    super('saved, not recalculated', { cause })
  }
}

// AC12: the form of a payment through the AMAP (co-producer → AMAP, or AMAP → producer), in a window.
function RecordPayment(props: {
  statement: AccountStatement
  periodId: string
  errorText: (e: unknown) => string
  onClose: () => void
  onRecorded: () => Promise<void>
}) {
  const t = useT(messages)
  const { lang } = useLanguage()
  const { holder, balance } = props.statement
  const [amount, setAmount] = useState(() => suggestedAmount(balance.cents, lang))
  const [method, setMethod] = useState<AMAPPaymentMethod>('BANK_TRANSFER')
  const [paidOn, setPaidOn] = useState(today())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()
  const kind = holder.kind === 'PRODUCER' ? 'PRODUCER' : 'CO_PRODUCER'

  const save = async () => {
    const cents = parseCents(amount)
    if (cents === null) {
      setError(t('invalidAmount'))
      return
    }
    try {
      setBusy(true)
      setError(undefined)
      await accountsApi.recordAmapPayment(props.periodId, { holder: { kind, id: holder.id }, amount: { cents, currency: 'EUR' }, method, paidOn })
      await props.onRecorded()
    } catch (e) {
      setError(props.errorText(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      title={kind === 'PRODUCER' ? t('recordFromAmapTitle', { name: holder.name }) : t('recordToAmapTitle', { name: holder.name })}
      hint={t('recordHint')}
      closeLabel={t('close')}
      onClose={props.onClose}
    >
      <form className="accounts-form" onSubmit={(e) => { e.preventDefault(); save() }}>
        <TextField label={t('amount')} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} required />
        <SelectField label={t('method')} value={method} onChange={(e) => setMethod(e.target.value as AMAPPaymentMethod)}>
          {METHODS.map((m) => <option key={m} value={m}>{t(`method_${m}`)}</option>)}
        </SelectField>
        <TextField label={t('paidOn')} type="date" max={today()} value={paidOn} onChange={(e) => setPaidOn(e.target.value)} required />
        {error && <Notice tone="error">{error}</Notice>}
        <div className="accounts-buttons">
          <Button type="button" variant="secondary" onClick={props.onClose}>{t('cancel')}</Button>
          <Button type="submit" disabled={busy}>{t('save')}</Button>
        </div>
      </form>
    </Modal>
  )
}
