import { type FormEvent, useEffect, useState } from 'react'
import { locale, useLanguage, useT } from '../i18n/language.ts'
import LanguageSwitch from '../i18n/LanguageSwitch.tsx'
import { farmsWith } from '../session/api.ts'
import { useSession } from '../session/SessionContext.ts'
import { AppShell, Badge, Button, Card, Notice, PageHeader, SelectField, Tabs, TextField, formatMoney } from '../ui'
import {
  api,
  ApiError,
  type Basket,
  type Catalogue as CatalogueData,
  type PackagingType,
  type Producer,
  type ProductFamily,
  type ProductType,
  type Product,
  type SimpleOffer,
  UNITS,
  type Unit,
} from './api.ts'
import { type Key, messages } from './messages.ts'
import PhotoField from './PhotoField.tsx'
import './catalogue.css'

type Filter = 'all' | 'offer' | 'basket' | 'product'
// The side panel: one form at a time, empty (new) or filled with the item being edited.
type Panel =
  | { kind: 'product'; item?: Product }
  | { kind: 'offer'; item?: SimpleOffer }
  | { kind: 'basket'; item?: Basket }
type Line = { key: number; productId: string; amount: string }
type OfferDraft = { productId: string; packagingType: string; amount: string; unit: string; price: string }

// US1: the producer defines the catalogue (simple products and composite baskets).
// Redesigned on 09/12 (Bruno; mockup "FAIR-AMAP: Cabaz e catálogo" in Claude Design, from the TP1 mockup D05):
// the catalogue list is the page, and "New product", "New offer" and "New basket" open one form at a time in a side
// panel (full width on a phone). Base components from src/ui; texts in PT and EN (TP1 NFR-13).
// T6: only the farms where the signed-in person may change the catalogue; the farm choice only shows with several.
export default function Catalogue() {
  const { lang } = useLanguage()
  const t = useT(messages)
  const me = useSession()
  const myFarms = farmsWith(me, 'CATALOGUE')
  const [allProducers, setProducers] = useState<Producer[]>([])
  const producers = me.fairAdministrator ? allProducers : allProducers.filter((p) => myFarms.some((f) => f.id === p.id))
  // ?producer=<id> opens a producer's catalogue directly; a person of one farm goes straight to it.
  const [producerId, setProducerId] = useState(
    () => new URLSearchParams(location.search).get('producer') ?? (myFarms.length === 1 ? myFarms[0].id : ''),
  )
  const [families, setFamilies] = useState<ProductFamily[]>([])
  const [types, setTypes] = useState<ProductType[]>([])
  const [packagingTypes, setPackagingTypes] = useState<PackagingType[]>([])
  const [data, setData] = useState<CatalogueData>({ products: [], simple: [], composite: [] })
  const [filter, setFilter] = useState<Filter>('all')
  const [panel, setPanel] = useState<Panel | null>(null)
  const [formRound, setFormRound] = useState(0) // a new key empties the panel's form (and its photo)
  const [familyId, setFamilyId] = useState('')
  const [typeId, setTypeId] = useState('')
  const [adding, setAdding] = useState<'' | 'family' | 'type' | 'packaging'>('')
  const [lines, setLines] = useState<Line[]>([])
  const [draft, setDraft] = useState<OfferDraft>({ productId: '', packagingType: '', amount: '', unit: 'KG', price: '' })
  const [confirming, setConfirming] = useState(false)
  const [brokenPhotos, setBrokenPhotos] = useState<string[]>([]) // photos that did not load show the name's initial
  const [done, setDone] = useState<'' | 'saved' | 'removed'>('')
  // The error is kept as it came and translated when shown, so it follows a change of language.
  const [error, setError] = useState<unknown>()

  const products = data.products

  const load = async (pid: string) => {
    const [p, f, tp, pk] = await Promise.all([api.producers(), api.families(), api.types(), api.packagingTypes()])
    setProducers(p)
    setFamilies(f)
    setTypes(tp)
    setPackagingTypes(pk)
    if (pid) setData(await api.catalogue(pid))
  }

  const run = async (action: () => Promise<unknown>, result: '' | 'saved' | 'removed' = '') => {
    try {
      setError(undefined)
      setDone('')
      await action()
      await load(producerId)
      setDone(result)
    } catch (e) {
      setError(e)
    }
  }

  useEffect(() => {
    load(producerId).catch(setError)
  }, [producerId])

  // The form opens in a modal window over the list (Bruno, 09/12: on a small screen the side panel fell below the list).
  // Escape closes it, the page behind does not scroll, and focus goes to the first field.
  useEffect(() => {
    if (!panel) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close()
    }
    document.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    requestAnimationFrame(() => document.querySelector<HTMLElement>('#cat-panel input, #cat-panel select')?.focus())
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
  }, [panel?.kind, panel?.item?.id, formRound])

  const errorText = (e: unknown) => {
    const key = `err_${e instanceof ApiError ? e.code : 'UNKNOWN'}`
    return key in messages[lang] ? t(key as Key) : t('err_UNKNOWN')
  }

  const field = (form: HTMLFormElement, name: string) => (form.elements.namedItem(name) as HTMLInputElement).value
  const photoOf = (form: HTMLFormElement) => {
    const url = field(form, 'photoUrl')
    if (!url) throw new ApiError('PHOTO_MISSING', 'photo missing')
    return url
  }
  const cents = (v: string) => Math.round(Number(v.replace(',', '.')) * 100)
  const euros = (c: number) => (c / 100).toFixed(2).replace('.', ',')
  const decimal = (n: number) => String(n).replace('.', ',')
  const unit = (u: Unit) => t(`unit_${u}` as Key)
  const amount = (n: number) => n.toLocaleString(locale(lang), { maximumFractionDigits: 3 })
  const productById = (id: string) => products.find((p) => p.id === id)
  const typeOf = (id: string) => types.find((tp) => tp.id === id)
  const familyName = (id: string) => families.find((f) => f.id === id)?.name ?? ''
  const producerName = producers.find((p) => p.id === producerId)?.name ?? ''
  // The six packaging types that come with the app are translated; a new one keeps the name it was given.
  const packName = (id: string) =>
    `pack_${id}` in messages[lang] ? t(`pack_${id}` as Key) : (packagingTypes.find((p) => p.id === id)?.name ?? '')
  const packagingText = (type: string, n: number, u: Unit) =>
    `${type ? `${packName(type)} · ` : ''}${amount(n)} ${unit(u)}`

  // ---- panel ------------------------------------------------------------------------------------
  const open = (next: Panel) => {
    setPanel(next)
    setFormRound((n) => n + 1)
    setConfirming(false)
    setAdding('')
    setDone('')
    if (next.kind === 'product') {
      setFamilyId(next.item ? (typeOf(next.item.typeId)?.familyId ?? '') : '')
      setTypeId(next.item?.typeId ?? '')
    }
    if (next.kind === 'basket') {
      setLines(
        (next.item?.composition ?? []).map((l, i) => ({ key: i, productId: l.productId, amount: decimal(l.quantity.amount) })),
      )
    }
    if (next.kind === 'offer') {
      const o = next.item
      setDraft({
        productId: o?.productId ?? '',
        packagingType: o?.packagingType ?? '',
        amount: o ? decimal(o.packaging.amount) : '',
        unit: o?.packaging.unit ?? 'KG',
        price: o ? euros(o.referencePrice.cents) : '',
      })
    }
  }
  const close = () => {
    setPanel(null)
    setConfirming(false)
  }

  const onProduct = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = e.currentTarget
    const id = panel?.kind === 'product' ? panel.item?.id : undefined
    void run(async () => {
      const body = {
        name: field(form, 'name'),
        description: field(form, 'description'),
        photoUrl: photoOf(form),
        typeId: field(form, 'typeId'),
        unit: field(form, 'unit') as Unit,
      }
      if (id) await api.updateProduct(producerId, id, body)
      else await api.createProduct(producerId, body)
      close()
    }, 'saved')
  }
  const onOffer = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const id = panel?.kind === 'offer' ? panel.item?.id : undefined
    void run(async () => {
      const body = {
        productId: draft.productId,
        packaging: { amount: Number(draft.amount.replace(',', '.')), unit: draft.unit as Unit },
        packagingType: draft.packagingType || null,
        referencePrice: { cents: cents(draft.price) },
      }
      if (id) await api.updateSimpleOffer(producerId, id, body)
      else await api.createSimpleOffer(producerId, body)
      close()
    }, 'saved')
  }
  const onBasket = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = e.currentTarget
    const id = panel?.kind === 'basket' ? panel.item?.id : undefined
    // each line uses the product's base unit (code review 07/12)
    const composition = lines
      .filter((l) => l.productId)
      .map((l) => ({
        productId: l.productId,
        quantity: { amount: Number(l.amount.replace(',', '.')) || 0, unit: productById(l.productId)?.unit ?? 'KG' },
      }))
    void run(async () => {
      const body = {
        name: field(form, 'name'),
        description: field(form, 'description'),
        photoUrl: photoOf(form),
        referencePrice: { cents: cents(field(form, 'price')) },
        composition,
      }
      if (id) await api.updateBasket(producerId, id, body)
      else await api.createBasket(producerId, body)
      close()
    }, 'saved')
  }
  const onRemove = () => {
    if (!panel?.item) return
    if (!confirming) {
      setConfirming(true)
      return
    }
    const id = panel.item.id
    const remove =
      panel.kind === 'product'
        ? () => api.deleteProduct(producerId, id)
        : panel.kind === 'offer'
          ? () => api.deleteSimpleOffer(producerId, id)
          : () => api.deleteBasket(producerId, id)
    void run(async () => {
      await remove()
      close()
    }, 'removed')
  }
  const onNewFamily = () => {
    const input = document.getElementById('cat-new-family') as HTMLInputElement | null
    const name = input?.value.trim() ?? ''
    void run(async () => {
      const family = await api.createFamily(name)
      setFamilyId(family.id)
      setAdding('')
    })
  }
  const onNewPackaging = () => {
    const input = document.getElementById('cat-new-packaging') as HTMLInputElement | null
    const name = input?.value.trim() ?? ''
    void run(async () => {
      const created = await api.createPackagingType(name)
      setDraft((d) => ({ ...d, packagingType: created.id })) // the new packaging is chosen in the offer
      setAdding('')
    })
  }
  const onNewType = () => {
    const input = document.getElementById('cat-new-type') as HTMLInputElement | null
    const name = input?.value.trim() ?? ''
    void run(async () => {
      const type = await api.createType(name, familyId)
      setTypeId(type.id) // the new type is chosen in the form
      setAdding('')
    })
  }

  // ---- the list ---------------------------------------------------------------------------------
  type Row = { id: string; photo: string; name: string; kind: string; tone: 'success' | 'neutral' | 'warning'; detail: string; price: string; edit: () => void }
  const offerRows: Row[] = data.simple.map((o) => ({
    id: o.id,
    photo: o.product?.photoUrl ?? '',
    name: o.product?.name ?? '',
    kind: t('kindOffer'),
    tone: 'neutral',
    detail: packagingText(o.packagingType ?? '', o.packaging.amount, o.packaging.unit),
    price: formatMoney(o.referencePrice.cents),
    edit: () => open({ kind: 'offer', item: o }),
  }))
  const basketRows: Row[] = data.composite.map((b) => ({
    id: b.id,
    photo: b.photoUrl,
    name: b.name,
    kind: t('basket'),
    tone: 'success',
    detail: b.composition
      .map((l) => `${amount(l.quantity.amount)} ${unit(l.quantity.unit)} ${productById(l.productId)?.name ?? ''}`)
      .join(' · '),
    price: formatMoney(b.referencePrice.cents),
    edit: () => open({ kind: 'basket', item: b }),
  }))
  const productRows: Row[] = products.map((p) => {
    const type = typeOf(p.typeId)
    return {
      id: p.id,
      photo: p.photoUrl,
      name: p.name,
      kind: t('kindProduct'),
      tone: 'neutral',
      detail: [t('countedInUnit', { unit: unit(p.unit) }), type && `${familyName(type.familyId)} › ${type.name}`]
        .filter(Boolean)
        .join(' · '),
      price: '—',
      edit: () => open({ kind: 'product', item: p }),
    }
  })
  const rows =
    filter === 'offer'
      ? offerRows
      : filter === 'basket'
        ? basketRows
        : filter === 'product'
          ? productRows
          : [...basketRows, ...offerRows, ...productRows]

  const unitOptions = UNITS.map((u) => (
    <option key={u} value={u}>
      {unit(u)}
    </option>
  ))
  const editing = !!panel?.item
  const panelTitle = !panel
    ? ''
    : panel.kind === 'product'
      ? t(editing ? 'editProduct' : 'newProduct')
      : panel.kind === 'offer'
        ? t(editing ? 'editOffer' : 'newOffer')
        : t(editing ? 'editBasket' : 'newBasket')
  const panelHint = !panel ? '' : t(panel.kind === 'product' ? 'productHint' : panel.kind === 'offer' ? 'offerHint' : 'basketHint')
  const photo = (defaultUrl?: string) => (
    <PhotoField
      label={t('photo')}
      hint={t('photoHint')}
      uploading={t('photoUploading')}
      alt={t('photoAlt')}
      defaultUrl={defaultUrl}
      onError={setError}
    />
  )
  const draftProduct = productById(draft.productId)
  const draftAmount = Number(draft.amount.replace(',', '.'))
  const formKey = `${panel?.kind}-${panel?.item?.id ?? 'new'}-${formRound}`

  return (
    <AppShell role="producer" active="catalogue" user={{ name: producerName || t('producer'), detail: me.person.name }}>
      <PageHeader
        eyebrow={producerName ? `${t('eyebrow')} · ${producerName}` : t('eyebrow')}
        title={t('title')}
        actions={
          <>
            <LanguageSwitch />
            {producerId && (
              <>
                <Button variant="secondary" onClick={() => open({ kind: 'product' })}>
                  {t('newProduct')}
                </Button>
                <Button variant="secondary" onClick={() => open({ kind: 'offer' })}>
                  {t('newOffer')}
                </Button>
                <Button onClick={() => open({ kind: 'basket' })}>{t('newBasket')}</Button>
              </>
            )}
          </>
        }
      />
      <p className="cat-intro">{t('pageIntro')}</p>

      {error !== undefined && (
        <div className="cat-toast">
          <Notice tone="error">
            <span>{errorText(error)}</span>
            <Button variant="link" aria-label={t('closeMessage')} onClick={() => setError(undefined)}>
              ×
            </Button>
          </Notice>
        </div>
      )}
      {done && error === undefined && (
        <div className="cat-toast">
          <Notice>
            <span>{t(done)}</span>
            <Button variant="link" aria-label={t('closeMessage')} onClick={() => setDone('')}>
              ×
            </Button>
          </Notice>
        </div>
      )}

      {producers.length > 1 && (
        <div className="cat-farm">
          <SelectField
            label={t('producer')}
            value={producerId}
            onChange={(e) => {
              close()
              setProducerId(e.target.value)
            }}
          >
            <option value="">{t('chooseProducer')}</option>
            {producers.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </SelectField>
        </div>
      )}

      {!producerId ? (
        <Card title={t('chooseProducerTitle')}>
          <p className="cat-hint">{t(producers.length > 1 ? 'chooseProducerText' : 'temporary')}</p>
        </Card>
      ) : (
        <div className="cat-layout">
          <section className="cat-list ui-card" aria-label={t('catalogue')}>
            <div className="cat-list-head">
              <h2>{t('catalogue')}</h2>
              <Tabs<Filter>
                value={filter}
                onChange={setFilter}
                options={[
                  { value: 'all', label: t('all') },
                  { value: 'offer', label: t('tabOffers') },
                  { value: 'basket', label: t('tabBaskets') },
                  { value: 'product', label: t('tabProducts') },
                ]}
              />
            </div>
            {rows.length === 0 ? (
              <p className="cat-hint cat-empty">{t('emptyCatalogue')}</p>
            ) : (
              <ul className="cat-rows">
                {rows.map((r) => (
                  <li key={r.id} className={panel?.item?.id === r.id ? 'is-open' : ''}>
                    {r.photo && !brokenPhotos.includes(r.photo) ? (
                      <img src={r.photo} alt="" onError={() => setBrokenPhotos((b) => [...b, r.photo])} />
                    ) : (
                      <span className="cat-tile" aria-hidden="true">
                        {r.name.charAt(0)}
                      </span>
                    )}
                    <div className="cat-row-text">
                      <div className="cat-row-name">
                        <strong>{r.name}</strong>
                        <Badge tone={r.tone}>{r.kind}</Badge>
                      </div>
                      <small>{r.detail}</small>
                    </div>
                    <span className="cat-row-price">{r.price}</span>
                    <Button variant="link" onClick={r.edit} aria-label={`${t('edit')} ${r.name}`}>
                      {t('edit')}
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {panel && (
            <div className="cat-overlay" onMouseDown={(e) => e.target === e.currentTarget && close()}>
            <aside id="cat-panel" className="cat-panel ui-card" role="dialog" aria-modal="true" aria-labelledby="cat-panel-title">
              <div className="cat-panel-head">
                <div>
                  <h2 id="cat-panel-title">{panelTitle}</h2>
                  <p className="cat-hint">{panelHint}</p>
                </div>
                <button type="button" className="cat-close" aria-label={t('closePanel')} onClick={close}>
                  ×
                </button>
              </div>

              {panel.kind === 'product' && (
                <form className="ui-form" onSubmit={onProduct} key={formKey}>
                  <TextField label={t('name')} name="name" defaultValue={panel.item?.name} required />
                  <div className="ui-form-row">
                    <SelectField label={t('family')} value={familyId} onChange={(e) => { setFamilyId(e.target.value); setTypeId('') }} required>
                      <option value="">{t('chooseFamily')}</option>
                      {families.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.name}
                        </option>
                      ))}
                    </SelectField>
                    <SelectField label={t('type')} name="typeId" value={typeId} onChange={(e) => setTypeId(e.target.value)} required>
                      <option value="">{t('chooseType')}</option>
                      {types
                        .filter((tp) => tp.familyId === familyId)
                        .map((tp) => (
                          <option key={tp.id} value={tp.id}>
                            {tp.name}
                          </option>
                        ))}
                    </SelectField>
                  </div>
                  <p className="cat-hint">{t('familyTypeHint')}</p>
                  <div className="cat-links">
                    <Button type="button" variant="link" onClick={() => setAdding(adding === 'family' ? '' : 'family')}>
                      {t('newFamilyLink')}
                    </Button>
                    <Button type="button" variant="link" onClick={() => setAdding(adding === 'type' ? '' : 'type')}>
                      {t('newTypeLink')}
                    </Button>
                  </div>
                  {adding === 'family' && (
                    <div className="cat-inline">
                      <TextField id="cat-new-family" label={t('newFamily')} placeholder={t('newFamilyPlaceholder')} />
                      <Button type="button" variant="secondary" onClick={onNewFamily}>
                        {t('addFamily')}
                      </Button>
                    </div>
                  )}
                  {adding === 'type' && (
                    <div className="cat-inline">
                      {/* the new type belongs to a family: the one chosen above, or chosen here */}
                      <SelectField label={t('family')} value={familyId} onChange={(e) => { setFamilyId(e.target.value); setTypeId('') }}>
                        <option value="">{t('chooseFamily')}</option>
                        {families.map((f) => (
                          <option key={f.id} value={f.id}>
                            {f.name}
                          </option>
                        ))}
                      </SelectField>
                      <TextField id="cat-new-type" label={t('newType')} placeholder={t('newTypePlaceholder')} />
                      <Button type="button" variant="secondary" onClick={onNewType} disabled={!familyId}>
                        {t('addType')}
                      </Button>
                    </div>
                  )}
                  <TextField label={t('description')} name="description" defaultValue={panel.item?.description} required />
                  {photo(panel.item?.photoUrl)}
                  <SelectField label={t('countedIn')} name="unit" defaultValue={panel.item?.unit}>
                    {unitOptions}
                  </SelectField>
                  <p className="cat-hint">{t('countedHint')}</p>
                  {panelActions()}
                </form>
              )}

              {panel.kind === 'offer' && (
                <form className="ui-form" onSubmit={onOffer} key={formKey}>
                  <SelectField
                    label={t('product')}
                    value={draft.productId}
                    onChange={(e) => setDraft({ ...draft, productId: e.target.value })}
                    required
                  >
                    <option value="">{t('chooseProduct')}</option>
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </SelectField>
                  <SelectField
                    label={t('packagingType')}
                    value={draft.packagingType}
                    onChange={(e) => setDraft({ ...draft, packagingType: e.target.value })}
                  >
                    <option value="">{t('pack_none')}</option>
                    {packagingTypes
                      .map((p) => ({ id: p.id, label: packName(p.id) }))
                      .sort((a, b) => a.label.localeCompare(b.label, locale(lang)))
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.label}
                        </option>
                      ))}
                  </SelectField>
                  <div className="cat-links">
                    <Button type="button" variant="link" onClick={() => setAdding(adding === 'packaging' ? '' : 'packaging')}>
                      {t('newPackagingLink')}
                    </Button>
                  </div>
                  {adding === 'packaging' && (
                    <div className="cat-inline">
                      <TextField id="cat-new-packaging" label={t('newPackaging')} placeholder={t('newPackagingPlaceholder')} />
                      <Button type="button" variant="secondary" onClick={onNewPackaging}>
                        {t('addPackaging')}
                      </Button>
                    </div>
                  )}
                  <div className="ui-form-row">
                    <TextField
                      label={t('amount')}
                      inputMode="decimal"
                      value={draft.amount}
                      onChange={(e) => setDraft({ ...draft, amount: e.target.value })}
                      required
                    />
                    <SelectField
                      label={t('packagingUnit')}
                      value={draft.unit}
                      onChange={(e) => setDraft({ ...draft, unit: e.target.value })}
                    >
                      {unitOptions}
                    </SelectField>
                  </div>
                  <TextField
                    label={t('price')}
                    inputMode="decimal"
                    value={draft.price}
                    onChange={(e) => setDraft({ ...draft, price: e.target.value })}
                    required
                  />
                  {draftProduct && draftAmount > 0 && (
                    <div className="cat-preview">
                      {t('previewLabel')}{' '}
                      <strong>
                        {draftProduct.name} · {packagingText(draft.packagingType, draftAmount, draft.unit as Unit)}
                        {draft.price && ` · ${formatMoney(cents(draft.price))}`}
                      </strong>
                    </div>
                  )}
                  {panelActions()}
                </form>
              )}

              {panel.kind === 'basket' && (
                <form className="ui-form" onSubmit={onBasket} key={formKey}>
                  <TextField label={t('basketName')} name="name" defaultValue={panel.item?.name} required />
                  <TextField label={t('description')} name="description" defaultValue={panel.item?.description} required />
                  {photo(panel.item?.photoUrl)}
                  <fieldset className="cat-composition">
                    <legend>{t('basketContents')}</legend>
                    {lines.length === 0 && <p className="cat-hint">{products.length === 0 ? t('addProductsFirst') : t('noLines')}</p>}
                    {lines.map((l) => {
                      const p = productById(l.productId)
                      const set = (change: Partial<Line>) =>
                        setLines(lines.map((x) => (x.key === l.key ? { ...x, ...change } : x)))
                      return (
                        <div className="cat-line" key={l.key}>
                          <select
                            className="ui-input"
                            aria-label={t('product')}
                            value={l.productId}
                            onChange={(e) => set({ productId: e.target.value })}
                          >
                            <option value="">{t('chooseProduct')}</option>
                            {products.map((x) => (
                              <option key={x.id} value={x.id}>
                                {x.name}
                              </option>
                            ))}
                          </select>
                          <input
                            className="ui-input"
                            inputMode="decimal"
                            aria-label={t('quantityOf', { name: p?.name ?? '' })}
                            value={l.amount}
                            onChange={(e) => set({ amount: e.target.value })}
                          />
                          <span className="cat-unit">{p ? unit(p.unit) : ''}</span>
                          <button
                            type="button"
                            className="cat-remove-line"
                            aria-label={t('removeLine')}
                            onClick={() => setLines(lines.filter((x) => x.key !== l.key))}
                          >
                            ×
                          </button>
                        </div>
                      )
                    })}
                    {products.length > 0 && (
                      <Button
                        type="button"
                        variant="link"
                        onClick={() => setLines([...lines, { key: Date.now(), productId: '', amount: '1' }])}
                      >
                        {t('addLine')}
                      </Button>
                    )}
                  </fieldset>
                  <TextField
                    label={t('price')}
                    name="price"
                    inputMode="decimal"
                    defaultValue={panel.item ? euros(panel.item.referencePrice.cents) : ''}
                    required
                  />
                  {panelActions()}
                </form>
              )}
            </aside>
            </div>
          )}
        </div>
      )}
    </AppShell>
  )

  function panelActions() {
    return (
      <div className="cat-form-actions">
        <Button type="submit">{editing ? t('save') : t('saveNew')}</Button>
        <Button type="button" variant="secondary" onClick={close}>
          {t('cancel')}
        </Button>
        {editing && (
          <Button type="button" variant="link" className="cat-delete" onClick={onRemove}>
            {confirming ? t('confirmRemove') : t('remove')}
          </Button>
        )}
      </div>
    )
  }
}
