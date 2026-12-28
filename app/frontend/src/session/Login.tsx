import { type FormEvent, type ReactNode, useEffect, useState } from 'react'
import { useLanguage, useT } from '../i18n/language.ts'
import LanguageSwitch from '../i18n/LanguageSwitch.tsx'
import { ApiError } from '../shared/apiError.ts'
import { Button, Notice, TextField } from '../ui'
import { type Me, sessionApi } from './api.ts'
import { type Key, messages } from './messages.ts'
import './session.css'

// Task T6: sign-in screen. Task T7: a visitor also creates their own account here (AC1) and asks for a link to
// choose a new password (AC9).
type Mode = 'signin' | 'register' | 'forgot'

export default function Login(props: { onSignedIn: (me: Me) => void }) {
  const t = useT(messages)
  const [mode, setMode] = useState<Mode>('signin')
  const [sent, setSent] = useState(false)
  const go = (m: Mode) => {
    setMode(m)
    setSent(false)
  }

  return (
    <LoginFrame title={t(mode === 'signin' ? 'title' : mode === 'register' ? 'registerTitle' : 'forgotTitle')}>
      {mode === 'signin' && (
        <Form submitLabel={t('submit')} busyLabel={t('signingIn')}
          onSubmit={async (v) => props.onSignedIn(await sessionApi.signIn(v('email'), v('password')))}>
          <p className="login-hint">{t('intro')}</p>
          <TextField label={t('email')} name="email" type="email" autoComplete="username" required autoFocus />
          <TextField label={t('password')} name="password" type="password" autoComplete="current-password" required />
        </Form>
      )}
      {mode === 'register' && (
        <Form submitLabel={t('createAccount')} busyLabel={t('creating')}
          onSubmit={async (v) =>
            props.onSignedIn(await sessionApi.createAccount({ name: v('name'), email: v('email'), password: v('password'), phone: v('phone') || undefined }))
          }>
          <p className="login-hint">{t('registerIntro')}</p>
          <TextField label={t('name')} name="name" autoComplete="name" required autoFocus maxLength={200} />
          <TextField label={t('email')} name="email" type="email" autoComplete="email" required />
          <TextField label={t('phone')} name="phone" type="tel" autoComplete="tel" />
          <TextField label={t('newPassword')} name="password" type="password" autoComplete="new-password" required minLength={8} />
        </Form>
      )}
      {mode === 'forgot' &&
        (sent ? (
          <Notice>{t('linkSent')}</Notice>
        ) : (
          <Form submitLabel={t('send')} busyLabel={t('sending')}
            onSubmit={async (v) => { await sessionApi.askPasswordLink(v('email')); setSent(true) }}>
            <p className="login-hint">{t('forgotIntro')}</p>
            <TextField label={t('email')} name="email" type="email" autoComplete="username" required autoFocus />
          </Form>
        ))}
      <div className="login-links">
        {mode === 'signin' ? (
          <>
            <span>{t('noAccount')} <Button variant="link" type="button" onClick={() => go('register')}>{t('createAccount')}</Button></span>
            <Button variant="link" type="button" onClick={() => go('forgot')}>{t('forgot')}</Button>
          </>
        ) : (
          <Button variant="link" type="button" onClick={() => go('signin')}>{mode === 'register' ? t('haveAccount') : t('backToSignIn')}</Button>
        )}
      </div>
    </LoginFrame>
  )
}

// Task T7, AC9: the page the emailed link opens (/password-reset?token=…), before sign-in.
// The token is taken out of the address at once, so it is not left in the browser history.
export function PasswordReset() {
  const t = useT(messages)
  const [token] = useState(() => new URLSearchParams(window.location.search).get('token') ?? '')
  const [done, setDone] = useState(false)
  useEffect(() => {
    window.history.replaceState(null, '', '/password-reset')
  }, [])
  return (
    <LoginFrame title={t('resetTitle')}>
      {done ? (
        <Notice>{t('resetDone')}</Notice>
      ) : !token ? (
        <Notice tone="error">{t('err_INVALID_RESET_LINK')}</Notice>
      ) : (
        <Form submitLabel={t('save')} busyLabel={t('saving')}
          onSubmit={async (v) => { await sessionApi.resetPassword(token, v('password')); setDone(true) }}>
          <p className="login-hint">{t('resetIntro')}</p>
          <TextField label={t('newPassword')} name="password" type="password" autoComplete="new-password" required minLength={8} autoFocus />
        </Form>
      )}
      <div className="login-links">
        <Button variant="link" type="button" onClick={() => window.location.assign('/')}>{t('backToSignIn')}</Button>
      </div>
    </LoginFrame>
  )
}

// The form on one side; on the other the brand and, for a visitor, the way to the AMAPs and their offer (US10).
function LoginFrame(props: { title: string; children: ReactNode }) {
  const t = useT(messages)
  return (
    <main className="login">
      <aside className="login-side">
        <div className="login-brand">
          <img src="/logo.png" alt="" width={64} height={64} />
          FAIR-AMAP
        </div>
        <p className="login-visitor">
          {t('findAmap')} <a href="/amaps">{t('seeAmaps')}</a>
        </p>
      </aside>
      <div className="login-main">
        <div className="login-lang"><LanguageSwitch /></div>
        <section className="login-form">
          <h1>{props.title}</h1>
          {props.children}
        </section>
      </div>
    </main>
  )
}

// A form that shows the API's error in the person's language and disables its button while sending.
function Form(props: {
  submitLabel: string
  busyLabel: string
  onSubmit: (value: (name: string) => string) => Promise<void>
  children: ReactNode
}) {
  const { lang } = useLanguage()
  const t = useT(messages)
  const [error, setError] = useState<unknown>()
  const [busy, setBusy] = useState(false)
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = e.currentTarget
    const value = (name: string) => (form.elements.namedItem(name) as HTMLInputElement | null)?.value.trim() ?? ''
    setBusy(true)
    setError(undefined)
    try {
      await props.onSubmit((name) => (name === 'password' ? (form.elements.namedItem(name) as HTMLInputElement).value : value(name)))
    } catch (err) {
      setError(err)
    } finally {
      setBusy(false)
    }
  }
  const errorKey = `err_${error instanceof ApiError ? error.code : 'UNKNOWN'}`
  return (
    <form className="ui-form" onSubmit={submit}>
      {props.children}
      {error !== undefined && <Notice tone="error">{errorKey in messages[lang] ? t(errorKey as Key) : t('err_UNKNOWN')}</Notice>}
      <Button type="submit" disabled={busy}>{busy ? props.busyLabel : props.submitLabel}</Button>
    </form>
  )
}
