import { useState } from 'react'
import { useLanguage, useT } from '../i18n/language.ts'
import LanguageSwitch from '../i18n/LanguageSwitch.tsx'
import { useSession } from '../session/SessionContext.ts'
import { AppShell, Button, Notice, PageHeader } from '../ui'
import AmapProducers from './AmapProducers.tsx'
import FarmApplications from './FarmApplications.tsx'
import { ApiError } from './api.ts'
import { type Key, messages } from './messages.ts'
import './subscriptionPeriods.css'

// The farms of the AMAP in use, for its managers: applications to answer, invitations and contacts (FR-08, P6).
// It was a section of the subscription periods screen, where managers did not look for it.
export default function Farms() {
  const { lang } = useLanguage()
  const t = useT(messages)
  const me = useSession()
  const amap = me.managedAmaps[0]
  const [error, setError] = useState<unknown>()
  const [accepted, setAccepted] = useState(0) // the list of the AMAP's farms is read again after a decision
  const errorText = (e: unknown) => {
    const key = `err_${e instanceof ApiError ? e.code : 'UNKNOWN'}`
    return key in messages[lang] ? t(key as Key) : t('err_UNKNOWN')
  }
  return (
    <AppShell role="manager" active="farms" user={{ name: t('manager'), detail: amap?.name ?? '—' }}>
      <PageHeader eyebrow={`${t('kicker')}${amap ? ` · ${amap.name}` : ''}`} title={t('farmsTitle')} actions={<LanguageSwitch />} />
      {error !== undefined && (
        <div className="periods-toast">
          <Notice tone="error">
            <span>{errorText(error)}</span>
            <Button variant="link" aria-label={t('closeMessage')} onClick={() => setError(undefined)}>×</Button>
          </Notice>
        </div>
      )}
      {amap && <FarmApplications amapId={amap.id} onError={setError} onDecided={() => setAccepted((n) => n + 1)} />}
      {amap && <AmapProducers key={accepted} amapId={amap.id} onError={setError} onChange={() => {}} />}
    </AppShell>
  )
}
