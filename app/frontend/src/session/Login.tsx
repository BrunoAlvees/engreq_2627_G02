import { type FormEvent, useState } from 'react'
import { useLanguage, useT } from '../i18n/language.ts'
import LanguageSwitch from '../i18n/LanguageSwitch.tsx'
import { ApiError } from '../shared/apiError.ts'
import { Button, Card, Notice, TextField } from '../ui'
import { type Me, sessionApi } from './api.ts'
import { type Key, messages } from './messages.ts'
import './session.css'

// Task T6: sign-in screen. Accounts are created by the AMAP's management or FAIR (account script in Sprint 1).
export default function Login(props: { onSignedIn: (me: Me) => void }) {
  const { lang } = useLanguage()
  const t = useT(messages)
  const [error, setError] = useState<unknown>()
  const [busy, setBusy] = useState(false)

  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = e.currentTarget
    const value = (name: string) => (form.elements.namedItem(name) as HTMLInputElement).value
    setBusy(true)
    setError(undefined)
    try {
      props.onSignedIn(await sessionApi.signIn(value('email'), value('password')))
    } catch (err) {
      setError(err)
      setBusy(false)
    }
  }
  const errorKey = `err_${error instanceof ApiError ? error.code : 'UNKNOWN'}`

  return (
    <main className="login">
      <div className="login-brand">
        <img src="/logo.png" alt="" width={56} height={56} />
        FAIR-AMAP
      </div>
      <Card title={t('title')} aside={<LanguageSwitch />}>
        <form className="ui-form" onSubmit={onSubmit}>
          <p className="login-hint">{t('intro')}</p>
          <TextField label={t('email')} name="email" type="email" autoComplete="username" required autoFocus />
          <TextField label={t('password')} name="password" type="password" autoComplete="current-password" required />
          {error !== undefined && (
            <Notice tone="error">{errorKey in messages[lang] ? t(errorKey as Key) : t('err_UNKNOWN')}</Notice>
          )}
          <Button type="submit" disabled={busy}>
            {busy ? t('signingIn') : t('submit')}
          </Button>
        </form>
      </Card>
    </main>
  )
}
