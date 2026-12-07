import { type FormEvent, useEffect, useState } from 'react'
import {
  api,
  type Catalogue as CatalogueData,
  euros,
  type Producer,
  type ProductFamily,
  type ProductType,
  type Product,
  UNITS,
  type Unit,
} from './api.ts'
import './catalogue.css'

// US1: the producer defines the catalogue (simple products and composite baskets).
// The producer is chosen here only until authentication exists (task T6).
export default function Catalogue() {
  const [producers, setProducers] = useState<Producer[]>([])
  // ?producer=<id> opens a producer's catalogue directly (until authentication exists, task T6).
  const [producerId, setProducerId] = useState(() => new URLSearchParams(location.search).get('producer') ?? '')
  const [families, setFamilies] = useState<ProductFamily[]>([])
  const [types, setTypes] = useState<ProductType[]>([])
  const [products, setProducts] = useState<Product[]>([])
  const [data, setData] = useState<CatalogueData>({ products: [], simple: [], composite: [] })
  const [message, setMessage] = useState('')

  const load = async (pid: string) => {
    const [p, f, t] = await Promise.all([api.producers(), api.families(), api.types()])
    setProducers(p)
    setFamilies(f)
    setTypes(t)
    if (pid) {
      const [prods, cat] = await Promise.all([api.products(pid), api.catalogue(pid)])
      setProducts(prods)
      setData(cat)
    }
  }

  const run = async (action: () => Promise<string | void>) => {
    try {
      setMessage('')
      const pid = (await action()) || producerId
      await load(pid)
    } catch (e) {
      setMessage((e as Error).message)
    }
  }

  useEffect(() => {
    load(producerId).catch((e) => setMessage((e as Error).message))
  }, [producerId])

  const field = (form: HTMLFormElement, name: string) => (form.elements.namedItem(name) as HTMLInputElement).value
  const cents = (v: string) => Math.round(Number(v.replace(',', '.')) * 100)
  const productName = (id: string) => products.find((p) => p.id === id)?.name ?? id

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

  return (
    <main className="cat">
      <h1>Product catalogue</h1>
      <p className="muted">User story 1 · the producer defines simple and composite products.</p>
      {message && <p role="alert" className="error">{message}</p>}

      <section>
        <h2>Producer (farm)</h2>
        <select value={producerId} onChange={(e) => setProducerId(e.target.value)} aria-label="Producer">
          <option value="">Choose a producer…</option>
          {producers.map((p) => (
            <option key={p.id} value={p.id}>{p.name}</option>
          ))}
        </select>
        <form onSubmit={onProducer} className="row">
          <input name="name" placeholder="New producer name" required />
          <button>Add producer</button>
        </form>
      </section>

      <section>
        <h2>Classification</h2>
        <form onSubmit={onFamily} className="row">
          <input name="name" placeholder="New product family (e.g. Vegetables)" required />
          <button>Add family</button>
        </form>
        <form onSubmit={onType} className="row">
          <input name="name" placeholder="New product type (e.g. Tubers)" required />
          <select name="familyId" required aria-label="Family">
            <option value="">Family…</option>
            {families.map((f) => (<option key={f.id} value={f.id}>{f.name}</option>))}
          </select>
          <button>Add type</button>
        </form>
      </section>

      {producerId && (
        <>
          <section>
            <h2>1. Product (what I produce)</h2>
            <form onSubmit={onProduct} className="grid">
              <input name="name" placeholder="Name" required />
              <input name="description" placeholder="Short description" required />
              <input name="photoUrl" placeholder="Photo URL (https://…)" required />
              <select name="typeId" required aria-label="Product type">
                <option value="">Type…</option>
                {types.map((t) => (<option key={t.id} value={t.id}>{t.name}</option>))}
              </select>
              <select name="unit" aria-label="Base unit" title="Unit in which the product is counted in baskets">
                {UNITS.map((u) => (<option key={u}>{u}</option>))}
              </select>
              <button>Add product</button>
            </form>
          </section>

          <section>
            <h2>2. Simple offer (product + packaging + reference price)</h2>
            <form onSubmit={onOffer} className="grid">
              <select name="productId" required aria-label="Product">
                <option value="">Product…</option>
                {products.map((p) => (<option key={p.id} value={p.id}>{p.name}</option>))}
              </select>
              <input name="amount" type="number" step="any" min="0" placeholder="Amount" required />
              <select name="unit" aria-label="Delivery unit">
                {UNITS.map((u) => (<option key={u}>{u}</option>))}
              </select>
              <input name="price" placeholder="Reference price (€)" required />
              <button>Add simple offer</button>
            </form>
          </section>

          <section>
            <h2>3. Composite offer (basket)</h2>
            <form onSubmit={onBasket} className="grid">
              <input name="name" placeholder="Basket name" required />
              <input name="description" placeholder="Short description" required />
              <input name="photoUrl" placeholder="Photo URL (https://…)" required />
              <input name="price" placeholder="Reference price (€)" required />
              <fieldset>
                <legend>Composition (leave 0 to skip)</legend>
                {products.length === 0 && <p className="muted">Add products first.</p>}
                {products.map((p) => (
                  <div className="row" key={p.id}>
                    <span>{p.name}</span>
                    <input name={`qty-${p.id}`} type="number" step="0.001" min="0" defaultValue="0" aria-label="Quantity" />
                    <span>{p.unit}</span>
                  </div>
                ))}
              </fieldset>
              <button>Add basket</button>
            </form>
          </section>

          <section>
            <h2>My catalogue</h2>
            <h3>Products I produce</h3>
            {data.products.length === 0 ? (
              <p className="muted">No products yet.</p>
            ) : (
              <ul>
                {data.products.map((p) => (
                  <li key={p.id}>{p.name} · {p.description} · counted in {p.unit}</li>
                ))}
              </ul>
            )}
            <h3>Offers</h3>
            <div className="cards">
              {data.simple.map((o) => (
                <article key={o.id} className="card">
                  {o.product && <img src={o.product.photoUrl} alt="" />}
                  <span className="tag">Simple</span>
                  <h3>{o.product?.name}</h3>
                  <p>{o.product?.description}</p>
                  <p><b>{euros(o.referencePrice.cents)}</b> · {o.packaging.amount} {o.packaging.unit}</p>
                </article>
              ))}
              {data.composite.map((b) => (
                <article key={b.id} className="card">
                  <img src={b.photoUrl} alt="" />
                  <span className="tag composite">Composite</span>
                  <h3>{b.name}</h3>
                  <p>{b.description}</p>
                  <p><b>{euros(b.referencePrice.cents)}</b></p>
                  <ul>
                    {b.composition.map((l) => (
                      <li key={l.productId}>{l.quantity.amount} {l.quantity.unit} · {productName(l.productId)}</li>
                    ))}
                  </ul>
                </article>
              ))}
              {data.simple.length + data.composite.length === 0 && <p className="muted">The catalogue is empty.</p>}
            </div>
          </section>
        </>
      )}
    </main>
  )
}
