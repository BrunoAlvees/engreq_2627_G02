import { useEffect, useState } from 'react'
import { locale, useLanguage, useT } from '../i18n/language.ts'
import LanguageSwitch from '../i18n/LanguageSwitch.tsx'
import { type AMAP, api, periodName, type SubscriptionPeriod } from '../subscriptionPeriods/api.ts'
import { useSession } from '../session/SessionContext.ts'
import { ApiError } from '../shared/apiError.ts'
import { AppShell, Badge, Button, Card, Notice, PageHeader, SelectField, Table, formatMoney } from '../ui'
import { type AccountStatement, accountsApi, type PeriodStatements } from './api.ts'
import { type Key, messages } from './messages.ts'
import './accounts.css'

// US5: the AMAP Manager triggers the calculation of the amounts to pay (co-producers) and to receive (producers)
// of a subscription period, with the balances carried over from the previous period.
// Built with the base components in src/ui; look of the TP1 mockups D08 (payments table) and D12 (per co-producer).
// Content from the domain model (AccountStatement). T6: only the AMAPs the signed-in person manages.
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
      accountsApi.statements(periodId)
        .then((d) => { if (current) setLoaded(d) })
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

  const errorText = (e: unknown) => {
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
          <Table numeric={[1, 2, 3, 4]} columns={[holderCol, t('colPrevious'), t('colPeriod'), paidCol, t('colBalance'), t('colStatus')]}>
            {rows.map((s) => (
              <tr key={s.id}>
                <td><strong>{s.holder.name}</strong></td>
                <td className="accounts-num">{formatMoney(s.previousBalance.cents)}</td>
                <td className="accounts-num">{formatMoney(s.periodAmount.cents)}</td>
                <td className="accounts-num">{formatMoney(s.payments.cents)}</td>
                <td className="accounts-num"><strong>{formatMoney(s.balance.cents)}</strong></td>
                <td>{status(s)}</td>
              </tr>
            ))}
            <tr className="accounts-total">
              <td>{t('total')}</td>
              <td className="accounts-num">{formatMoney(sum((s) => s.previousBalance.cents))}</td>
              <td className="accounts-num">{formatMoney(sum((s) => s.periodAmount.cents))}</td>
              <td className="accounts-num">{formatMoney(sum((s) => s.payments.cents))}</td>
              <td className="accounts-num">{formatMoney(sum((s) => s.balance.cents))}</td>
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

  return (
    <AppShell role="manager" active="accounts" user={{ name: t('manager'), detail: amapName || '—' }}>
      <PageHeader eyebrow={`${t('kicker')}${amapName ? ` · ${amapName}` : ''}`} title={t('title')} actions={<LanguageSwitch />} />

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
              </>
            )}
          </>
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
