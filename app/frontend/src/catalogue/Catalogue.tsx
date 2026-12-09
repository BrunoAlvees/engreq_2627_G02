import { type FormEvent, useEffect, useState } from 'react'
import { locale, useLanguage, useT } from '../i18n/language.ts'
import LanguageSwitch from '../i18n/LanguageSwitch.tsx'
import { farmsWith } from '../session/api.ts'
import { useSession } from '../session/SessionContext.ts'
import { AppShell, Badge, Button, Card, Notice, PageHeader, SelectField, Table, Tabs, TextField, formatMoney } from '../ui'
import {
  api,
  ApiError,
  type Catalogue as CatalogueData,
  type Producer,
  type ProductFamily,
  type ProductType,
  type Product,
  UNITS,
  type Unit,
} from './api.ts'
import { type Key, messages } from './messages.ts'
import './catalogue.css'

type Filter = 'all' | 'simple' | 'basket'

// US1: the producer defines the catalogue (simple products and composite baskets).
// Built with the base components in src/ui; look of the TP1 mockup D05. Texts in PT and EN (TP1 NFR-13).
// T6: only the farms where the signed-in person may change the catalogue (FAIR also sees all, to add farms).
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

  const run = async (action: () => Promise<string | void>) => {
    try {
      setError(undefined)
      const pid = (await action()) || producerId
      await load(pid)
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
  const cents = (v: string) => Math.round(Number(v.replace(',', '.')) * 100)
  const productName = (id: string) => products.find((p) => p.id === id)?.name ?? id
  const unit = (u: Unit) => t(`unit_${u}` as Key)
  const amount = (n: number) => n.toLocaleString(locale(lang), { maximumFractionDigits: 3 })
  const producerName = producers.find((p) => p.id === producerId)?.name ?? ''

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
    void run(async () => {
      await api.createProduct(producerId, {
        name: field(form, 'name'),
        description: field(form, 'description'),
        photoUrl: field(form, 'photoUrl'),
        typeId: field(form, 'typeId'),
        unit: field(form, 'unit') as Unit,
      })
      form.reset()
    })
  }
  const onOffer = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = e.currentTarget
    void run(async () => {
      await api.createSimpleOffer(producerId, {
        productId: field(form, 'productId'),
        packaging: { amount: Number(field(form, 'amount')), unit: field(form, 'unit') as Unit },
        referencePrice: { cents: cents(field(form, 'price')) },
      })
      form.reset()
    })
  }
  const onBasket = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = e.currentTarget
    // each line uses the product's base unit (code review 07/12)
    const composition = products
      .map((p) => ({ productId: p.id, quantity: { amount: Number(field(form, `qty-${p.id}`) || 0), unit: p.unit } }))
      .filter((l) => l.quantity.amount > 0)
    void run(async () => {
      await api.createBasket(producerId, {
        name: field(form, 'name'),
        description: field(form, 'description'),
        photoUrl: field(form, 'photoUrl'),
        referencePrice: { cents: cents(field(form, 'price')) },
        composition,
      })
      form.reset()
    })
  }

  const unitOptions = UNITS.map((u) => (
    <option key={u} value={u}>
      {unit(u)}
    </option>
  ))
  const showSimple = filter !== 'basket'
  const showBaskets = filter !== 'simple'
  const offers = (showSimple ? data.simple.length : 0) + (showBaskets ? data.composite.length : 0)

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

      <div className="ui-grid-2">
        <Card title={t('producerCard')}>
          <div className="ui-form">
            <SelectField label={t('producer')} value={producerId} onChange={(e) => setProducerId(e.target.value)}>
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
            <Card title={t('productTitle')}>
              <form className="ui-form" onSubmit={onProduct}>
                <div className="ui-form-row">
                  <TextField label={t('name')} name="name" required />
                  <SelectField label={t('type')} name="typeId" required>
                    <option value="">{t('chooseType')}</option>
                    {types.map((tp) => (
                      <option key={tp.id} value={tp.id}>
                        {tp.name}
                      </option>
                    ))}
                  </SelectField>
                </div>
                <TextField label={t('description')} name="description" required />
                <TextField label={t('photoUrl')} name="photoUrl" type="url" required />
                <SelectField label={t('baseUnit')} name="unit" title={t('baseUnitHint')}>
                  {unitOptions}
                </SelectField>
                <Button type="submit">{t('addProduct')}</Button>
              </form>
            </Card>

            <Card title={t('offerTitle')}>
              <form className="ui-form" onSubmit={onOffer}>
                <SelectField label={t('product')} name="productId" required>
                  <option value="">{t('chooseProduct')}</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </SelectField>
                <div className="ui-form-row">
                  <TextField label={t('amount')} name="amount" type="number" step="any" min="0" required />
                  <SelectField label={t('packagingUnit')} name="unit">
                    {unitOptions}
                  </SelectField>
                </div>
                <TextField label={t('price')} name="price" inputMode="decimal" required />
                <Button type="submit">{t('addOffer')}</Button>
              </form>
            </Card>
          </div>

          <Card highlight title={t('basketTitle')}>
            <form className="ui-form" onSubmit={onBasket}>
              <div className="ui-form-row">
                <TextField label={t('basketName')} name="name" required />
                <TextField label={t('price')} name="price" inputMode="decimal" required />
              </div>
              <TextField label={t('description')} name="description" required />
              <TextField label={t('photoUrl')} name="photoUrl" type="url" required />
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
                      defaultValue="0"
                      aria-label={t('quantityOf', { name: p.name })}
                    />
                    <span className="cat-unit">{unit(p.unit)}</span>
                  </label>
                ))}
              </fieldset>
              <Button type="submit">{t('addBasket')}</Button>
            </form>
          </Card>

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
              <Table columns={[t('colOffer'), t('colKind'), t('colPrice'), t('colContents')]}>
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
                      <td>
                        {amount(o.packaging.amount)} {unit(o.packaging.unit)}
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
                    </tr>
                  ))}
              </Table>
            )}
          </Card>

          <Card title={t('products')}>
            {data.products.length === 0 ? (
              <p className="cat-hint">{t('noProducts')}</p>
            ) : (
              <Table columns={[t('product'), t('description'), t('colUnit')]}>
                {data.products.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <strong>{p.name}</strong>
                    </td>
                    <td>{p.description}</td>
                    <td>{unit(p.unit)}</td>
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
