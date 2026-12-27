import { type FormEvent, type ReactNode, useState } from 'react'
import { Button, TextField } from '../ui'

// Task T7 (AC10, AC11, AC12): names a person by email, for an AMAP or a farm. The name is needed only when the email
// has no account yet (the backend answers NAME_REQUIRED). `extra`: more fields (the farm's roles); `onSubmit` throws
// on error and the caller shows it, so the typed values stay.
export default function NamePersonForm(props: {
  nameLabel: string
  emailLabel: string
  submitLabel: string
  extra?: ReactNode
  onSubmit: (person: { name: string; email: string }, form: HTMLFormElement) => Promise<void>
}) {
  const [busy, setBusy] = useState(false)
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = e.currentTarget
    const value = (n: string) => (form.elements.namedItem(n) as HTMLInputElement).value.trim()
    setBusy(true)
    try {
      await props.onSubmit({ name: value('name'), email: value('email') }, form)
      form.reset()
    } catch {
      // the caller already shows the error
    } finally {
      setBusy(false)
    }
  }
  return (
    <form className="ui-form" onSubmit={submit}>
      <TextField label={props.emailLabel} name="email" type="email" required autoComplete="off" />
      <TextField label={props.nameLabel} name="name" autoComplete="off" />
      {props.extra}
      <div className="ui-actions">
        <Button type="submit" disabled={busy}>{props.submitLabel}</Button>
      </div>
    </form>
  )
}
