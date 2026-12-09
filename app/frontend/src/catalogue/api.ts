// REST client for the product catalogue (US1). Types mirror the backend domain types.
import { ApiError } from '../shared/apiError.ts'

export { ApiError }
export const UNITS = ['KG', 'G', 'L', 'ML', 'UNIT', 'DOZEN', 'BUNCH'] as const
export type Unit = (typeof UNITS)[number]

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
  packaging: Quantity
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

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`/api${path}`, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new ApiError(data?.error?.code ?? 'UNKNOWN', data?.error?.message ?? `Request failed (${res.status})`)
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
  products: (pid: string) => call<Product[]>('GET', `/producers/${pid}/products`),
  createProduct: (pid: string, body: Omit<Product, 'id'>) => call<Product>('POST', `/producers/${pid}/products`, body),
  createSimpleOffer: (pid: string, body: { productId: string; packaging: Quantity; referencePrice: { cents: number } }) =>
    call<SimpleOffer>('POST', `/producers/${pid}/simple-offers`, body),
  createBasket: (
    pid: string,
    body: {
      name: string
      description: string
      photoUrl: string
      referencePrice: { cents: number }
      composition: { productId: string; quantity: Quantity }[]
    },
  ) => call<Basket>('POST', `/producers/${pid}/baskets`, body),
  catalogue: (pid: string) => call<Catalogue>('GET', `/producers/${pid}/catalogue`),
}

export const euros = (cents: number) => (cents / 100).toLocaleString('pt-PT', { style: 'currency', currency: 'EUR' })
