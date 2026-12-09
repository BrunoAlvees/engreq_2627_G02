import { type FormEvent, useEffect, useState } from 'react'
import { locale, useLanguage, useT } from '../i18n/language.ts'
import LanguageSwitch from '../i18n/LanguageSwitch.tsx'
import { farmsWith } from '../session/api.ts'
import { useSession } from '../session/SessionContext.ts'
import { AppShell, Badge, Button, Card, Notice, PageHeader, SelectField, Table, Tabs, TextField, formatMoney } from '../ui'
import {
  api,
  ApiError,
  type Basket,
  type Catalogue as CatalogueData,
  PACKAGING_TYPES,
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

type Filter = 'all' | 'simple' | 'basket'
// What is being edited in the forms above (09/12: AC9 on screen); null = the forms create new items.
type Editing = { kind: 'product'; item: Product } | { kind: 'offer'; item: SimpleOffer } | { kind: 'basket'; item: Basket }

// US1: the producer defines the catalogue (simple products and composite baskets).
// Built with the base components in src/ui; look of the TP1 mockup D05. Texts in PT and EN (TP1 NFR-13).
// T6: only the farms where the signed-in person may change the catalogue (FAIR also sees all, to add farms).
// 09/12 (Bruno): photos are uploaded from the phone, simple offers have a packaging type, and items are edited and
// deleted on this screen.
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
  const [products, setProducts] = useState<Product[]>([])
  const [data, setData] = useState<CatalogueData>({ products: [], simple: [], composite: [] })
  const [filter, setFilter] = useState<Filter>('all')
  const [editing, setEditing] = useState<Editing | null>(null)
  const [confirming, setConfirming] = useState('') // id of the item whose delete waits for a second click
  const [done, setDone] = useState<'' | 'saved' | 'removed'>('')
  // New forms get a new key after each save, so they start empty again (and the photo field too).
  const [formRound, setFormRound] = useState(0)
  // The error is kept as it came and translated when shown, so it follows a change of language.
  const [error, setError] = useState<unknown>()

  const load = async (pid: string) => {
    const [p, f, tp] = await Promise.all([api.producers(), api.families(), api.types()])
    setProducers(p)
    setFamilies(f)
    setTypes(tp)
    if (pid) {
      const [prods, cat] = await Promise.all([api.products(pid), api.catalogue(pid)])
      setProducts(prods)
      setData(cat)
    }
  }

  const run = async (action: () => Promise<string | void>, result: '' | 'saved' | 'removed' = '') => {
    try {
      setError(undefined)
      setDone('')
      const pid = (await action()) || producerId
      await load(pid)
      setDone(result)
    } catch (e) {
      setError(e)
    }
  }

  useEffect(() => {
    load(producerId).catch(setError)
  }, [producerId])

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
  const productName = (id: string) => products.find((p) => p.id === id)?.name ?? id
  const unit = (u: Unit) => t(`unit_${u}` as Key)
  const amount = (n: number) => n.toLocaleString(locale(lang), { maximumFractionDigits: 3 })
  const producerName = producers.find((p) => p.id === producerId)?.name ?? ''
  const packaging = (o: SimpleOffer) =>
    `${o.packagingType ? `${t(`pack_${o.packagingType}` as Key)} · ` : ''}${amount(o.packaging.amount)} ${unit(o.packaging.unit)}`

  // After a save the forms go back to "new"; editing scrolls to the form being used.
  const finish = () => {
    setEditing(null)
    setFormRound((n) => n + 1)
  }
  const startEdit = (e: Editing) => {
    setEditing(e)
    setConfirming('')
    setDone('')
    requestAnimationFrame(() => document.getElementById(`form-${e.kind}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
  }
  const remove = (id: string, action: () => Promise<unknown>) => {
    if (confirming !== id) {
      setConfirming(id)
      return
    }
    setConfirming('')
    if (editing?.item.id === id) setEditing(null)
    void run(async () => {
      await action()
    }, 'removed')
  }

  const onProducer = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = e.currentTarget
    void run(async () => {
      const p = await api.createProducer(field(form, 'name'))
      setProducerId(p.id)
      form.reset()
      return p.id
    })
  }
  const onFamily = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = e.currentTarget
    void run(async () => {
      await api.createFamily(field(form, 'name'))
      form.reset()
    })
  }
  const onType = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = e.currentTarget
    void run(async () => {
      await api.createType(field(form, 'name'), field(form, 'familyId'))
      form.reset()
    })
  }
  const onProduct = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = e.currentTarget
    const id = editing?.kind === 'product' ? editing.item.id : ''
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
      finish()
    }, 'saved')
  }
  const onOffer = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = e.currentTarget
    const id = editing?.kind === 'offer' ? editing.item.id : ''
    void run(async () => {
      const body = {
        productId: field(form, 'productId'),
        packaging: { amount: Number(field(form, 'amount').replace(',', '.')), unit: field(form, 'unit') as Unit },
        packagingType: (field(form, 'packagingType') || null) as PackagingType | null,
        referencePrice: { cents: cents(field(form, 'price')) },
      }
      if (id) await api.updateSimpleOffer(producerId, id, body)
      else await api.createSimpleOffer(producerId, body)
      finish()
    }, 'saved')
  }
  const onBasket = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = e.currentTarget
    const id = editing?.kind === 'basket' ? editing.item.id : ''
    // each line uses the product's base unit (code review 07/12)
    const composition = products
      .map((p) => ({ productId: p.id, quantity: { amount: Number(field(form, `qty-${p.id}`) || 0), unit: p.unit } }))
      .filter((l) => l.quantity.amount > 0)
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
      finish()
    }, 'saved')
  }

  const unitOptions = UNITS.map((u) => (
    <option key={u} value={u}>
      {unit(u)}
    </option>
  ))
  const showSimple = filter !== 'basket'
  const showBaskets = filter !== 'simple'
  const offers = (showSimple ? data.simple.length : 0) + (showBaskets ? data.composite.length : 0)

  const editProduct = editing?.kind === 'product' ? editing.item : undefined
  const editOffer = editing?.kind === 'offer' ? editing.item : undefined
  const editBasket = editing?.kind === 'basket' ? editing.item : undefined
  const formActions = (add: string, isEditing: boolean) => (
    <div className="cat-form-actions">
      <Button type="submit">{isEditing ? t('save') : add}</Button>
      {isEditing && (
        <Button type="button" variant="secondary" onClick={finish}>
          {t('cancel')}
        </Button>
      )}
    </div>
  )
  const rowActions = (id: string, onEdit: () => void, onRemove: () => Promise<unknown>) => (
    <div className="cat-actions">
      <Button variant="link" onClick={onEdit}>
        {t('edit')}
      </Button>
      <Button variant="link" onClick={() => remove(id, onRemove)}>
        {confirming === id ? t('confirmRemove') : t('remove')}
      </Button>
      {confirming === id && (
        <Button variant="link" onClick={() => setConfirming('')}>
          {t('cancel')}
        </Button>
      )}
    </div>
  )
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

  return (
    <AppShell role="producer" active="catalogue" user={{ name: producerName || t('producer'), detail: '' }}>
      <PageHeader eyebrow={t('eyebrow')} title={t('title')} actions={<LanguageSwitch />} />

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

      <div className="ui-grid-2">
        <Card title={t('producerCard')}>
          <div className="ui-form">
            <SelectField
              label={t('producer')}
              value={producerId}
              onChange={(e) => {
                setEditing(null)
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
            {me.fairAdministrator && (
              <form className="cat-inline" onSubmit={onProducer}>
                <TextField label={t('newProducer')} name="name" required />
                <Button variant="secondary">{t('add')}</Button>
              </form>
            )}
            <p className="cat-hint">{t('temporary')}</p>
          </div>
        </Card>

        <Card title={t('classification')}>
          <div className="ui-form">
            <p className="cat-hint">{t('classificationHint')}</p>
            <form className="cat-inline" onSubmit={onFamily}>
              <TextField label={t('newFamily')} name="name" placeholder={t('newFamilyPlaceholder')} required />
              <Button variant="secondary">{t('addFamily')}</Button>
            </form>
            <form className="cat-inline" onSubmit={onType}>
              <TextField label={t('newType')} name="name" placeholder={t('newTypePlaceholder')} required />
              <SelectField label={t('family')} name="familyId" required>
                <option value="">{t('chooseFamily')}</option>
                {families.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </SelectField>
              <Button variant="secondary">{t('addType')}</Button>
            </form>
          </div>
        </Card>
      </div>

      {!producerId && (
        <Card title={t('chooseProducerTitle')}>
          <p className="cat-hint">{t('chooseProducerText')}</p>
        </Card>
      )}

      {producerId && (
        <>
          <div className="ui-grid-2">
            <div id="form-product">
              <Card highlight={!!editProduct} title={editProduct ? t('editProduct') : t('productTitle')}>
                <form className="ui-form" onSubmit={onProduct} key={`product-${editProduct?.id ?? formRound}`}>
                  <div className="ui-form-row">
                    <TextField label={t('name')} name="name" defaultValue={editProduct?.name} required />
                    <SelectField label={t('type')} name="typeId" defaultValue={editProduct?.typeId ?? ''} required>
                      <option value="">{t('chooseType')}</option>
                      {types.map((tp) => (
                        <option key={tp.id} value={tp.id}>
                          {tp.name}
                        </option>
                      ))}
                    </SelectField>
                  </div>
                  <TextField label={t('description')} name="description" defaultValue={editProduct?.description} required />
                  {photo(editProduct?.photoUrl)}
                  <SelectField label={t('baseUnit')} name="unit" title={t('baseUnitHint')} defaultValue={editProduct?.unit}>
                    {unitOptions}
                  </SelectField>
                  {formActions(t('addProduct'), !!editProduct)}
                </form>
              </Card>
            </div>

            <div id="form-offer">
              <Card highlight={!!editOffer} title={editOffer ? t('editOffer') : t('offerTitle')}>
                <form className="ui-form" onSubmit={onOffer} key={`offer-${editOffer?.id ?? formRound}`}>
                  <SelectField label={t('product')} name="productId" defaultValue={editOffer?.productId ?? ''} required>
                    <option value="">{t('chooseProduct')}</option>
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </SelectField>
                  <SelectField label={t('packagingType')} name="packagingType" defaultValue={editOffer?.packagingType ?? ''}>
                    <option value="">{t('pack_none')}</option>
                    {PACKAGING_TYPES.map((p) => (
                      <option key={p} value={p}>
                        {t(`pack_${p}` as Key)}
                      </option>
                    ))}
                  </SelectField>
                  <div className="ui-form-row">
                    <TextField
                      label={t('amount')}
                      name="amount"
                      inputMode="decimal"
                      defaultValue={editOffer ? String(editOffer.packaging.amount).replace('.', ',') : ''}
                      required
                    />
                    <SelectField label={t('packagingUnit')} name="unit" defaultValue={editOffer?.packaging.unit}>
                      {unitOptions}
                    </SelectField>
                  </div>
                  <TextField
                    label={t('price')}
                    name="price"
                    inputMode="decimal"
                    defaultValue={editOffer ? euros(editOffer.referencePrice.cents) : ''}
                    required
                  />
                  {formActions(t('addOffer'), !!editOffer)}
                </form>
              </Card>
            </div>
          </div>

          <div id="form-basket">
            <Card highlight title={editBasket ? t('editBasket') : t('basketTitle')}>
              <form className="ui-form" onSubmit={onBasket} key={`basket-${editBasket?.id ?? formRound}`}>
                <div className="ui-form-row">
                  <TextField label={t('basketName')} name="name" defaultValue={editBasket?.name} required />
                  <TextField
                    label={t('price')}
                    name="price"
                    inputMode="decimal"
                    defaultValue={editBasket ? euros(editBasket.referencePrice.cents) : ''}
                    required
                  />
                </div>
                <TextField label={t('description')} name="description" defaultValue={editBasket?.description} required />
                {photo(editBasket?.photoUrl)}
                <fieldset className="cat-composition">
                  <legend>{t('composition')}</legend>
                  {products.length === 0 && <p className="cat-hint">{t('addProductsFirst')}</p>}
                  {products.map((p) => (
                    <label className="cat-line" key={p.id}>
                      <span>{p.name}</span>
                      <input
                        className="ui-input"
                        name={`qty-${p.id}`}
                        type="number"
                        step="0.001"
                        min="0"
                        defaultValue={String(editBasket?.composition.find((l) => l.productId === p.id)?.quantity.amount ?? 0)}
                        aria-label={t('quantityOf', { name: p.name })}
                      />
                      <span className="cat-unit">{unit(p.unit)}</span>
                    </label>
                  ))}
                </fieldset>
                {formActions(t('addBasket'), !!editBasket)}
              </form>
            </Card>
          </div>

          <Card
            title={t('catalogue')}
            aside={
              <Tabs<Filter>
                value={filter}
                onChange={setFilter}
                options={[
                  { value: 'all', label: t('all') },
                  { value: 'simple', label: t('simple') },
                  { value: 'basket', label: t('baskets') },
                ]}
              />
            }
          >
            {offers === 0 ? (
              <p className="cat-hint">{t('emptyCatalogue')}</p>
            ) : (
              <Table columns={[t('colOffer'), t('colKind'), t('colPrice'), t('colContents'), t('colActions')]}>
                {showSimple &&
                  data.simple.map((o) => (
                    <tr key={o.id}>
                      <td>
                        <div className="cat-offer">
                          {o.product && <img src={o.product.photoUrl} alt="" />}
                          <span>
                            <strong>{o.product?.name}</strong>
                            <small>{o.product?.description}</small>
                          </span>
                        </div>
                      </td>
                      <td>
                        <Badge tone="neutral">{t('simple')}</Badge>
                      </td>
                      <td>{formatMoney(o.referencePrice.cents)}</td>
                      <td>{packaging(o)}</td>
                      <td>
                        {rowActions(
                          o.id,
                          () => startEdit({ kind: 'offer', item: o }),
                          () => api.deleteSimpleOffer(producerId, o.id),
                        )}
                      </td>
                    </tr>
                  ))}
                {showBaskets &&
                  data.composite.map((b) => (
                    <tr key={b.id}>
                      <td>
                        <div className="cat-offer">
                          <img src={b.photoUrl} alt="" />
                          <span>
                            <strong>{b.name}</strong>
                            <small>{b.description}</small>
                          </span>
                        </div>
                      </td>
                      <td>
                        <Badge tone="success">{t('basket')}</Badge>
                      </td>
                      <td>{formatMoney(b.referencePrice.cents)}</td>
                      <td>
                        <ul className="cat-lines">
                          {b.composition.map((l) => (
                            <li key={l.productId}>
                              {amount(l.quantity.amount)} {unit(l.quantity.unit)} · {productName(l.productId)}
                            </li>
                          ))}
                        </ul>
                      </td>
                      <td>
                        {rowActions(
                          b.id,
                          () => startEdit({ kind: 'basket', item: b }),
                          () => api.deleteBasket(producerId, b.id),
                        )}
                      </td>
                    </tr>
                  ))}
              </Table>
            )}
          </Card>

          <Card title={t('products')}>
            {data.products.length === 0 ? (
              <p className="cat-hint">{t('noProducts')}</p>
            ) : (
              <Table columns={[t('product'), t('description'), t('colUnit'), t('colActions')]}>
                {data.products.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <div className="cat-offer">
                        <img src={p.photoUrl} alt="" />
                        <strong>{p.name}</strong>
                      </div>
                    </td>
                    <td>{p.description}</td>
                    <td>{unit(p.unit)}</td>
                    <td>
                      {rowActions(
                        p.id,
                        () => startEdit({ kind: 'product', item: p }),
                        () => api.deleteProduct(producerId, p.id),
                      )}
                    </td>
                  </tr>
                ))}
              </Table>
            )}
          </Card>
        </>
      )}
    </AppShell>
  )
}
