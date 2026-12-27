import { useEffect, useState } from 'react'
import { useLanguage, useT } from '../i18n/language.ts'
import { Button, Modal, Notice } from '../ui'
import { ApiError, type BasketExclusions, exclusionsApi } from './api.ts'
import { type Key, messages } from './messages.ts'
import './exclusions.css'

// US9 (AC1, AC2, AC6): in "As minhas subscrições" the co-producer ticks, for each basket of one subscription, the farm
// products they prefer not to receive and, for each, the products that can come instead. Saving replaces the list of
// that basket (unticking everything removes it). No TP1 mockup has this window; it uses the base components.

type Choice = Record<string, string[]> // excluded productId -> substitute productIds, per basket

export function ExclusionsModal(props: { subscriptionId: string; farm: string; onClose: () => void }) {
  const { lang } = useLanguage()
  const t = useT(messages)
  const [baskets, setBaskets] = useState<BasketExclusions[]>()
  const [choices, setChoices] = useState<Record<string, Choice>>({})
  const [busy, setBusy] = useState('')
  const [saved, setSaved] = useState('')
  const [error, setError] = useState<unknown>()

  useEffect(() => {
    let current = true
    exclusionsApi.ofSubscription(props.subscriptionId)
      .then((r) => {
        if (!current) return
        setBaskets(r.baskets)
        setChoices(Object.fromEntries(r.baskets.map((b) => [b.basket.id, Object.fromEntries(b.exclusions.map((e) => [e.product.id, e.substitutes.map((s) => s.id)]))])))
      })
      .catch((e) => current && setError(e))
    return () => { current = false }
  }, [props.subscriptionId])

  const errorText = (e: unknown) => {
    const k = `err_${e instanceof ApiError ? e.code : 'UNKNOWN'}`
    return k in messages[lang] ? t(k as Key) : t('err_UNKNOWN')
  }
  const change = (basketId: string, f: (c: Choice) => Choice) => {
    setSaved('')
    setChoices((all) => ({ ...all, [basketId]: f(all[basketId] ?? {}) }))
  }
  // Ticking a product as not wanted also takes it out of the substitutes of the others (the backend refuses that).
  const toggleExcluded = (basketId: string, productId: string, on: boolean) =>
    change(basketId, (c) => {
      const next: Choice = {}
      for (const [p, subs] of Object.entries(c)) if (p !== productId) next[p] = on ? subs.filter((s) => s !== productId) : subs
      if (on) next[productId] = []
      return next
    })
  const toggleSubstitute = (basketId: string, productId: string, substituteId: string, on: boolean) =>
    change(basketId, (c) => ({ ...c, [productId]: on ? [...(c[productId] ?? []), substituteId] : (c[productId] ?? []).filter((s) => s !== substituteId) }))

  const save = (b: BasketExclusions) => {
    const c = choices[b.basket.id] ?? {}
    setBusy(b.basket.id)
    setError(undefined)
    // In the order of the farm's products, so the list reads the same each time.
    const list = b.products.filter((p) => p.id in c).map((p) => ({ productId: p.id, substituteProductIds: c[p.id] }))
    exclusionsApi.define(props.subscriptionId, b.basket.id, list)
      .then((r) => {
        // what the server kept (a product deleted meanwhile is gone)
        setChoices((all) => ({ ...all, [b.basket.id]: Object.fromEntries(r.exclusions.map((e) => [e.product.id, e.substitutes.map((x) => x.id)])) }))
        setSaved(b.basket.id)
      })
      .catch(setError)
      .finally(() => setBusy(''))
  }

  return (
    <Modal title={t('modalTitle', { farm: props.farm })} hint={t('modalHint')} closeLabel={t('close')} onClose={props.onClose}>
      <div className="excl-stack">
        {error !== undefined && <Notice tone="error">{errorText(error)}</Notice>}
        {!baskets && error === undefined && <p className="excl-hint">{t('loading')}</p>}
        {baskets?.map((b) => {
          const c = choices[b.basket.id] ?? {}
          return (
            <section key={b.basket.id} className="excl-basket">
              <h3>{b.basket.name}</h3>
              <ul className="excl-list">
                {b.products.map((p) => {
                  const excluded = p.id in c
                  const others = b.products.filter((o) => o.id !== p.id && !(o.id in c))
                  return (
                    <li key={p.id}>
                      <label className="excl-check">
                        <input type="checkbox" checked={excluded} onChange={(e) => toggleExcluded(b.basket.id, p.id, e.target.checked)} />
                        {t('notWanted', { name: p.name })}
                      </label>
                      {excluded && (
                        <fieldset className="excl-subs">
                          <legend>{t('substitutesOf', { name: p.name })}</legend>
                          {others.length === 0 ? <span className="excl-hint">{t('noSubstitutes')}</span> : others.map((o) => (
                            <label key={o.id} className="excl-check excl-sub">
                              <input type="checkbox" checked={c[p.id].includes(o.id)} onChange={(e) => toggleSubstitute(b.basket.id, p.id, o.id, e.target.checked)} />
                              {o.name}
                            </label>
                          ))}
                        </fieldset>
                      )}
                    </li>
                  )
                })}
              </ul>
              <div className="excl-foot">
                {saved === b.basket.id ? <span className="excl-hint">{t('saved')}</span> : <span />}
                <Button disabled={busy !== ''} onClick={() => save(b)}>{busy === b.basket.id ? t('saving') : t('save')}</Button>
              </div>
            </section>
          )
        })}
      </div>
    </Modal>
  )
}
