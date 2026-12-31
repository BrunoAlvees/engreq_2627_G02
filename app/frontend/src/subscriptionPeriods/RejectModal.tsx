import { type FormEvent, useState } from 'react'
import { useT } from '../i18n/language.ts'
import { Button, Modal } from '../ui'
import { messages } from './messages.ts'

// T7 review: rejecting a farm needs the reason. `onReject` throws nothing: the page shows its own errors.
export default function RejectModal(props: { name: string; onReject: (reason: string) => void; onClose: () => void }) {
  const t = useT(messages)
  const [reason, setReason] = useState('')
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (reason.trim()) props.onReject(reason.trim())
  }
  return (
    <Modal title={t('rejectTitle', { name: props.name })} hint={t('rejectHint')} closeLabel={t('rejectCancel')} onClose={props.onClose}>
      <form className="ui-form" onSubmit={submit}>
        <label className="ui-field">{t('rejectReason')}
          <textarea className="ui-input" rows={3} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} required />
        </label>
        <div className="ui-actions">
          <Button type="button" variant="secondary" onClick={props.onClose}>{t('rejectCancel')}</Button>
          <Button type="submit">{t('rejectConfirm')}</Button>
        </div>
      </form>
    </Modal>
  )
}
