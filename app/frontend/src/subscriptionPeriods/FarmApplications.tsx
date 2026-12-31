import { useCallback, useEffect, useState } from 'react'
import { useLanguage, useT } from '../i18n/language.ts'
import { type FarmApplication, lisbonDay, membersApi } from '../members/api.ts'
import { Badge, Button, Card, Table } from '../ui'
import { regionName } from '../visitors/regions.ts'
import { messages } from './messages.ts'
import RejectModal from './RejectModal.tsx'

// FR-08: farms not on the platform yet that asked to supply this AMAP. Accepting one registers it.
export default function FarmApplications(props: { amapId: string; onError: (e: unknown) => void; onDecided: () => void }) {
  const { amapId, onError, onDecided } = props
  const t = useT(messages)
  const { lang } = useLanguage()
  const [list, setList] = useState<FarmApplication[]>([])
  const [rejected, setRejected] = useState<FarmApplication[]>([]) // T7 review: the management still sees them
  const [busy, setBusy] = useState(false)
  const [rejecting, setRejecting] = useState<FarmApplication>()

  const load = useCallback(
    () => Promise.all([membersApi.farmApplications(amapId), membersApi.rejectedFarmApplications(amapId)]).then(([waiting, refused]) => {
      setList(waiting)
      setRejected(refused)
    }),
    [amapId],
  )
  useEffect(() => {
    load().catch(onError)
  }, [load, onError])

  const decide = async (id: string, status: 'APPROVED' | 'REJECTED', reason?: string) => {
    setBusy(true)
    onError(undefined)
    try {
      await membersApi.decideFarm(amapId, id, status, reason)
      onDecided()
    } catch (e) {
      onError(e)
    }
    await load().catch(onError)
    setBusy(false)
  }

  if (list.length === 0 && rejected.length === 0) return null
  return (
    <Card title={t('newFarmsTitle')}>
      <p className="periods-hint">{t(list.length > 0 ? 'newFarmsHint' : 'noNewFarms')}</p>
      {list.length > 0 && <Table stack columns={[t('colProducer'), t('colWhoAsks'), t('colWhere'), t('colWhat'), t('colMethod'), t('colWhen'), '']}>
        {list.map((a) => (
          <tr key={a.id}>
            <td><strong>{a.farmName}</strong></td>
            <td>{a.person?.name}<br />{a.person?.email}</td>
            <td data-label={t('colWhere')}>{regionName(a.region, lang)}</td>
            <td data-label={t('colWhat')}>{a.mainProducts}</td>
            <td data-label={t('colMethod')}>{t(a.farmingMethod === 'ORGANIC' ? 'organic' : 'notOrganic')}</td>
            <td data-label={t('colWhen')}>{lisbonDay(a.requestedAt)}</td>
            <td>
              <Button variant="link" disabled={busy} onClick={() => void decide(a.id, 'APPROVED')}>{t('approve')}</Button>{' '}
              <Button variant="link" disabled={busy} onClick={() => setRejecting(a)}>{t('reject')}</Button>
            </td>
          </tr>
        ))}
      </Table>}
      {rejected.length > 0 && (
        <>
          <h3>{t('rejectedFarmsTitle')}</h3>
          <Table stack columns={[t('colProducer'), t('colWhoAsks'), t('colWhat'), t('colRejectedOn'), t('colState')]}>
            {rejected.map((a) => (
              <tr key={a.id}>
                <td><strong>{a.farmName}</strong></td>
                <td>{a.person?.name}<br />{a.person?.email}</td>
                <td data-label={t('colWhat')}>{a.mainProducts}</td>
                <td data-label={t('colRejectedOn')}>{a.decidedAt ? lisbonDay(a.decidedAt) : '—'}</td>
                <td>
                  <Badge tone="neutral">{t('rejected')}</Badge>
                  {a.rejectionReason && <p className="periods-hint">{t('rejectionWhy', { reason: a.rejectionReason })}</p>}
                </td>
              </tr>
            ))}
          </Table>
        </>
      )}
      {rejecting && (
        <RejectModal name={rejecting.farmName} onClose={() => setRejecting(undefined)}
          onReject={(reason) => { setRejecting(undefined); void decide(rejecting.id, 'REJECTED', reason) }} />
      )}
    </Card>
  )
}
