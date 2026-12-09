import { useEffect, useState } from 'react'
import { useT } from '../i18n/language.ts'
import { SelectField, TextField, formatDate } from '../ui'
import { type Key, messages } from './messages.ts'
import { firstWeekday, repeatedDates, weekdayOf } from './recurrence.ts'

// Delivery dates that repeat inside the period, e.g. every other Tuesday (Bruno, 09/12). It only proposes the dates:
// each one is then added as a DeliveryDate, as when they are added one at a time (no new class, no rule stored).
// `existing` dates are shown but not added again.
export default function RepeatedDates(props: {
  start: string
  end: string
  existing?: string[]
  onChange: (dates: string[]) => void
}) {
  const t = useT(messages)
  const valid = !!props.start && !!props.end && props.start <= props.end
  const [weekday, setWeekday] = useState(() => (props.start ? weekdayOf(props.start) : 2))
  const [everyWeeks, setEveryWeeks] = useState(2)
  const [first, setFirst] = useState('')
  // The first delivery follows the period start and the weekday, until the manager picks another one.
  const firstDate = first && valid && first >= props.start && first <= props.end && weekdayOf(first) === weekday
    ? first
    : valid ? firstWeekday(props.start, weekday) : ''
  const all = valid && firstDate <= props.end ? repeatedDates(firstDate, props.end, everyWeeks) : []
  const existing = new Set(props.existing ?? [])
  const toAdd = all.filter((d) => !existing.has(d))
  const key = toAdd.join(',')

  const { onChange } = props
  useEffect(() => {
    onChange(key ? key.split(',') : [])
  }, [key, onChange])

  const short = (iso: string) => formatDate(iso).slice(0, 5)
  return (
    <div className="periods-repeat">
      <div className="ui-form-row">
        <SelectField label={t('weekdayLabel')} value={weekday} onChange={(e) => setWeekday(Number(e.target.value))}>
          {[1, 2, 3, 4, 5, 6, 0].map((d) => (
            <option key={d} value={d}>
              {t(`wd_${d}` as Key)}
            </option>
          ))}
        </SelectField>
        <SelectField label={t('every')} value={everyWeeks} onChange={(e) => setEveryWeeks(Number(e.target.value))}>
          <option value={1}>{t('every1')}</option>
          <option value={2}>{t('every2')}</option>
          <option value={3}>{t('every3')}</option>
          <option value={4}>{t('every4')}</option>
        </SelectField>
        <TextField
          label={t('firstDate')}
          type="date"
          value={firstDate}
          min={props.start || undefined}
          max={props.end || undefined}
          disabled={!valid}
          onChange={(e) => {
            setFirst(e.target.value)
            if (e.target.value) setWeekday(weekdayOf(e.target.value))
          }}
        />
      </div>
      {valid && (
        <p className="periods-preview" aria-live="polite">
          {all.length === 0 ? (
            t('previewNone')
          ) : (
            <>
              <strong>{t('previewCount', { n: toAdd.length })}</strong>{' '}
              {all.map((d) => (
                <span key={d} className={existing.has(d) ? 'periods-chip is-existing' : 'periods-chip'}>
                  {short(d)}
                </span>
              ))}
              {all.length > toAdd.length && <> {t('previewExisting', { n: all.length - toAdd.length })}</>}
            </>
          )}
        </p>
      )}
    </div>
  )
}
