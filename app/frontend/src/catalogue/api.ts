// REST client for the product catalogue (US1). Types mirror the backend domain types.
import { ApiError } from '../shared/apiError.ts'

export { ApiError }
export const UNITS = ['KG', 'G', 'L', 'ML', 'UNIT', 'DOZEN', 'BUNCH'] as const
export type Unit = (typeof UNITS)[number]
// How a simple offer is packed (bag, box...); null = sold loose. The content stays amount + unit (a 5 kg bag).
// Packaging types are a list shared by all farms (09/12): BAG, BOX, TRAY, JAR, BOTTLE and NET come with the app and
// are translated on screen; the ones producers add are shown with their name.
export interface PackagingType {
  id: string
  name: string
}

export interface Quantity {
  amount: number
  unit: Unit
}
export interface Money {
  cents: number
  currency: 'EUR'
}
export interface Producer {
  id: string
  name: string
}
export interface ProductFamily {
  id: string
  name: string
}
export interface ProductType {
  id: string
  name: string
  familyId: string
}
export interface Product {
  id: string
  name: string
  description: string
  photoUrl: string
  typeId: string
  unit: Unit // base unit: basket lines of this product use it
}
export interface SimpleOffer {
  id: string
  kind: 'simple'
  productId: string
  packaging: Quantity
  packagingType: string | null
  referencePrice: Money
  product?: Product
}
export interface Basket {
  id: string
  kind: 'composite'
  name: string
  description: string
  photoUrl: string
  referencePrice: Money
  composition: { productId: string; quantity: Quantity }[]
}
export interface Catalogue {
  products: Product[]
  simple: SimpleOffer[]
  composite: Basket[]
}

type SimpleOfferBody = {
  productId: string
  packaging: Quantity
  packagingType: string | null
  referencePrice: { cents: number }
}
type BasketBody = {
  name: string
  description: string
  photoUrl: string
  referencePrice: { cents: number }
  composition: { productId: string; quantity: Quantity }[]
}

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const photo = body instanceof Blob
  const res = await fetch(`/api${path}`, {
    method,
    headers: photo ? { 'Content-Type': body.type } : body ? { 'Content-Type': 'application/json' } : undefined,
    body: photo ? body : body ? JSON.stringify(body) : undefined,
  })
  const data = await res.json().catch(() => ({}))
  // 502-504: the server is restarting (a new version is being installed) or cannot be reached (Bruno, 09/12).
  const fallback = res.status >= 502 && res.status <= 504 ? 'UNAVAILABLE' : 'UNKNOWN'
  if (!res.ok) throw new ApiError(data?.error?.code ?? fallback, data?.error?.message ?? `Request failed (${res.status})`)
  return data as T
}

export const api = {
  producers: () => call<Producer[]>('GET', '/producers'),
  // The AMAPs a farm supplies, with whether it is active there (P6); the offer screen (US3) uses it.
  amapsOf: (producerId: string) =>
    call<{ amap: { id: string; name: string }; active: boolean }[]>('GET', `/producers/${producerId}/amaps`),
  createProducer: (name: string) => call<Producer>('POST', '/producers', { name }),
  families: () => call<ProductFamily[]>('GET', '/product-families'),
  createFamily: (name: string) => call<ProductFamily>('POST', '/product-families', { name }),
  types: () => call<ProductType[]>('GET', '/product-types'),
  createType: (name: string, familyId: string) => call<ProductType>('POST', '/product-types', { name, familyId }),
  packagingTypes: () => call<PackagingType[]>('GET', '/packaging-types'),
  createPackagingType: (name: string) => call<PackagingType>('POST', '/packaging-types', { name }),
  products: (pid: string) => call<Product[]>('GET', `/producers/${pid}/products`),
  createProduct: (pid: string, body: Omit<Product, 'id'>) => call<Product>('POST', `/producers/${pid}/products`, body),
  updateProduct: (pid: string, id: string, body: Omit<Product, 'id'>) =>
    call<Product>('PUT', `/producers/${pid}/products/${id}`, body),
  deleteProduct: (pid: string, id: string) => call<void>('DELETE', `/producers/${pid}/products/${id}`),
  createSimpleOffer: (pid: string, body: SimpleOfferBody) => call<SimpleOffer>('POST', `/producers/${pid}/simple-offers`, body),
  updateSimpleOffer: (pid: string, id: string, body: SimpleOfferBody) =>
    call<SimpleOffer>('PUT', `/producers/${pid}/simple-offers/${id}`, body),
  deleteSimpleOffer: (pid: string, id: string) => call<void>('DELETE', `/producers/${pid}/simple-offers/${id}`),
  createBasket: (pid: string, body: BasketBody) => call<Basket>('POST', `/producers/${pid}/baskets`, body),
  updateBasket: (pid: string, id: string, body: BasketBody) => call<Basket>('PUT', `/producers/${pid}/baskets/${id}`, body),
  deleteBasket: (pid: string, id: string) => call<void>('DELETE', `/producers/${pid}/baskets/${id}`),
  // The image itself; the answer's url goes in photoUrl.
  uploadPhoto: (photo: Blob) => call<{ id: string; url: string }>('POST', '/photos', photo),
  catalogue: (pid: string) => call<Catalogue>('GET', `/producers/${pid}/catalogue`),
}

export const euros = (cents: number) => (cents / 100).toLocaleString('pt-PT', { style: 'currency', currency: 'EUR' })
