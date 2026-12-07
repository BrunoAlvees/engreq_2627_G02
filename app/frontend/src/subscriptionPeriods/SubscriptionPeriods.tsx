import { type FormEvent, useCallback, useEffect, useState } from 'react'
import { type AMAP, api, type PeriodOpening, showDate, type SubscriptionPeriod } from './api.ts'
import './subscriptionPeriods.css'

// US2: the AMAP Manager defines a subscription period, its delivery dates, and opens it (producers are notified).
// The AMAP is chosen here only until authentication exists (task T6).
export default function SubscriptionPeriods() {
  const [amaps, setAmaps] = useState<AMAP[]>([])
  // ?amap=<id> opens an AMAP directly (until authentication exists, task T6).
  const [amapId, setAmapId] = useState(() => new URLSearchParams(location.search).get('amap') ?? '')
  const [periods, setPeriods] = useState<SubscriptionPeriod[]>([])
  const [selectedId, setSelectedId] = useState('')
  const [opening, setOpening] = useState<PeriodOpening>()
  const [message, setMessage] = useState('')

  const load = useCallback(async () => {
    setAmaps(await api.amaps())
    setPeriods(amapId ? await api.periods(amapId) : [])
  }, [amapId])

  useEffect(() => {
    load().catch((e) => setMessage((e as Error).message))
  }, [load])

  const run = async (action: () => Promise<void>) => {
    try {
      setMessage('')
      await action()
      await load()
    } catch (e) {
      setMessage((e as Error).message)
    }
  }

  const field = (form: HTMLFormElement, name: string) => (form.elements.namedItem(name) as HTMLInputElement).value
  const selected = periods.find((p) => p.id === selectedId)
  const amapName = amaps.find((a) => a.id === amapId)?.name

  const onAmap = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = e.currentTarget
    void run(async () => {
      const amap = await api.createAmap(field(form, 'name'))
      setAmapId(amap.id)
      form.reset()
    })
  }
  const onPeriod = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = e.currentTarget
    void run(async () => {
      const period = await api.createPeriod(amapId, field(form, 'start'), field(form, 'end'))
      setSelectedId(period.id)
      setOpening(undefined)
      form.reset()
    })
  }
  const onDate = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = e.currentTarget
    void run(async () => {
      await api.addDate(selectedId, field(form, 'date'))
      form.reset()
    })
  }
  const onOpen = () =>
    run(async () => {
      if (!confirm('Open this period? The producers of the AMAP are notified and the dates can no longer change.')) return
      setOpening(await api.open(selectedId))
    })

  return (
    <main className="periods">
      <h1>Subscription periods</h1>
      <p className="muted">AMAP Manager: define the period and its delivery dates, then open it to notify the producers.</p>
      {message && <p className="error" role="alert">{message}</p>}

      <section>
        <h2>AMAP</h2>
        <div className="row">
          <select
            aria-label="AMAP"
            value={amapId}
            onChange={(e) => {
              setAmapId(e.target.value)
              setSelectedId('')
              setOpening(undefined)
            }}
          >
            <option value="">Choose an AMAP…</option>
            {amaps.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
          <form className="row" onSubmit={onAmap}>
            <input name="name" placeholder="New AMAP name" aria-label="New AMAP name" required />
            <button>Add AMAP</button>
          </form>
        </div>
        <p className="muted small">Temporary: AMAPs will come from the platform once authentication exists (T6).</p>
      </section>

      {amapId && (
        <>
          <section>
            <h2>New period</h2>
            <form className="row" onSubmit={onPeriod}>
              <label>
                Start <input type="date" name="start" required />
              </label>
              <label>
                End <input type="date" name="end" required />
              </label>
              <button>Create period (draft)</button>
            </form>
          </section>

          <section>
            <h2>Periods of {amapName}</h2>
            {periods.length === 0 ? (
              <p className="muted">No periods yet.</p>
            ) : (
              <table>
                <thead>
                  <tr>
                    <th>Period</th>
                    <th>Delivery dates</th>
                    <th>Status</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {periods.map((p) => (
                    <tr key={p.id} className={p.id === selectedId ? 'selected' : undefined}>
                      <td>
                        {showDate(p.start)} – {showDate(p.end)}
                      </td>
                      <td>{p.deliveryDates.length}</td>
                      <td>
                        <span className={`tag ${p.status.toLowerCase()}`}>{p.status === 'DRAFT' ? 'Draft' : 'Open'}</span>
                      </td>
                      <td>
                        <button
                          className="secondary"
                          onClick={() => {
                            setSelectedId(p.id)
                            setOpening(undefined)
                          }}
                        >
                          {p.status === 'DRAFT' ? 'Edit dates' : 'View'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        </>
      )}

      {selected && (
        <section className="detail">
          <h2>
            Period {showDate(selected.start)} – {showDate(selected.end)}{' '}
            <span className={`tag ${selected.status.toLowerCase()}`}>{selected.status === 'DRAFT' ? 'Draft' : 'Open'}</span>
          </h2>

          <h3>Delivery dates</h3>
          {selected.deliveryDates.length === 0 ? (
            <p className="muted">No delivery dates yet.</p>
          ) : (
            <ul className="dates">
              {selected.deliveryDates.map((d) => (
                <li key={d.id}>
                  {showDate(d.date)}
                  {selected.status === 'DRAFT' && (
                    <button
                      className="link"
                      aria-label={`Remove ${showDate(d.date)}`}
                      onClick={() => run(() => api.removeDate(selected.id, d.id))}
                    >
                      Remove
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}

          {selected.status === 'DRAFT' ? (
            <>
              <form className="row" onSubmit={onDate}>
                <label>
                  Delivery date{' '}
                  <input type="date" name="date" min={selected.start} max={selected.end} required />
                </label>
                <button>Add date</button>
              </form>
              <div className="row">
                <button onClick={onOpen} disabled={selected.deliveryDates.length === 0}>
                  Open period and notify producers
                </button>
                {selected.deliveryDates.length === 0 && <span className="muted small">Add at least one delivery date first.</span>}
              </div>
            </>
          ) : (
            <p className="muted">The period is open: its delivery dates can no longer change.</p>
          )}

          {opening && opening.period.id === selected.id && (
            <div className="notice" role="status">
              <strong>Period opened.</strong>{' '}
              {opening.notifications.length === 0
                ? 'No producers to notify yet (the producer list comes with US1).'
                : `${opening.notifications.filter((n) => n.status === 'SENT').length} of ${opening.notifications.length} producers notified by email.`}
              {opening.notifications.some((n) => n.status === 'FAILED') && (
                <ul>
                  {opening.notifications
                    .filter((n) => n.status === 'FAILED')
                    .map((n) => (
                      <li key={n.producerId}>Email to producer {n.producerId} failed.</li>
                    ))}
                </ul>
              )}
            </div>
          )}
        </section>
      )}
    </main>
  )
}
