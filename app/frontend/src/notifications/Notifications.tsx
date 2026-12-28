import { useEffect, useState } from 'react'
import { useLanguage, useT } from '../i18n/language.ts'
import LanguageSwitch from '../i18n/LanguageSwitch.tsx'
import { useSession } from '../session/SessionContext.ts'
import { AppShell, Badge, Button, Card, Modal, Notice, PageHeader, Table } from '../ui'
import { type Notification, notificationsApi } from './api.ts'
import { linkOf, sentAt, shellRole } from './format.ts'
import { messages } from './messages.ts'
import './notifications.css'

// Task T8: a person sees the notifications sent to them, newest first (AC4; only their own, AC5). A manager of the
// AMAP in use also sees every notification the AMAP sent, with those that failed (AC6). Each one opens with the text
// of the email (in Portuguese, AC1).
export default function Notifications() {
  const { lang } = useLanguage()
  const t = useT(messages)
  const me = useSession()
  const amap = me.managedAmaps[0] // the AMAP in use, when the person manages it (session/currentAmap.ts)
  const [mine, setMine] = useState<Notification[]>()
  const [ofAmap, setOfAmap] = useState<Notification[]>()
  const [open, setOpen] = useState<Notification>()
  const [error, setError] = useState(false)

  useEffect(() => {
    setError(false)
    notificationsApi.mine().then(setMine, () => setError(true))
    if (amap) notificationsApi.ofAmap(amap.id).then(setOfAmap, () => setError(true))
  }, [amap?.id])

  const result = (n: Notification) =>
    n.status === 'SENT' ? <Badge tone="success">{t('sent')}</Badge>
      : <Badge tone="warning">{t('failed')}{n.failure && ` · ${t(`failure_${n.failure}`)}`}</Badge>
  const view = (n: Notification) => <Button variant="link" onClick={() => setOpen(n)}>{t('open')}</Button>
  // only on the person's own notifications: the link is to the screen of whoever received it
  const go = (n: Notification) => {
    const path = linkOf(n.text)
    return path && <Button variant="link" onClick={() => window.location.assign(path)}>{t('go')}</Button>
  }
  const failed = ofAmap?.filter((n) => n.status === 'FAILED').length ?? 0

  return (
    <AppShell role={shellRole(me)} active="notifications"
      only={shellRole(me) === 'coproducer' && me.coProducerOf.length === 0 ? ['join', 'notifications'] : undefined}
      user={{ name: me.person.name, detail: me.person.email }}>
      <PageHeader eyebrow={t('kicker')} title={t('title')} actions={<LanguageSwitch />} />
      <div className="notifications-stack">
        <p className="notifications-hint">{t('intro')}</p>
        {error && <Notice tone="error">{t('err_UNKNOWN')}</Notice>}
        {mine && (
          <Card>
            {mine.length === 0 ? <p>{t('none')}</p> : (
              <Table columns={[t('colDate'), t('colEvent'), t('colSubject'), t('colResult'), '']}>
                {mine.map((n) => (
                  <tr key={n.id}>
                    <td>{sentAt(n.createdAt, lang)}</td>
                    <td>{t(`ev_${n.event}`)}</td>
                    <td>{n.subject}</td>
                    <td>{result(n)}</td>
                    <td className="notifications-actions">{view(n)} {go(n)}</td>
                  </tr>
                ))}
              </Table>
            )}
          </Card>
        )}
        {amap && ofAmap && (
          <Card title={t('amapTitle', { amap: amap.name })} aside={failed > 0 && <Badge tone="warning">{t('failedCount', { n: failed })}</Badge>}>
            <p className="notifications-hint">{t('amapIntro')}</p>
            {ofAmap.length === 0 ? <p>{t('amapNone')}</p> : (
              <Table columns={[t('colDate'), t('colEvent'), t('colRecipient'), t('colResult'), '']}>
                {ofAmap.map((n) => (
                  <tr key={n.id}>
                    <td>{sentAt(n.createdAt, lang)}</td>
                    <td>{t(`ev_${n.event}`)}</td>
                    <td>{n.failure === 'NO_EMAIL_ADDRESS' ? t('noAddress', { name: n.recipient }) : n.recipient}</td>
                    <td>{result(n)}</td>
                    <td>{n.failure !== 'NO_EMAIL_ADDRESS' && view(n)}</td>
                  </tr>
                ))}
              </Table>
            )}
          </Card>
        )}
      </div>
      {open && (
        <Modal title={open.subject} hint={`${sentAt(open.createdAt, lang)} · ${open.recipient}`} closeLabel={t('close')} onClose={() => setOpen(undefined)}>
          <pre className="notifications-text">{open.text}</pre>
          {mine?.some((n) => n.id === open.id) && go(open)}
        </Modal>
      )}
    </AppShell>
  )
}
