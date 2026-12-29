import type { DeliveredProduct, Quantity } from './api.ts'

export interface ProductTotal {
  productId: string
  productName: string
  quantity: Quantity
}

// US8, AC12: what was delivered of each product over several periods, the largest quantities first.
export function sumByProduct(rows: DeliveredProduct[]): ProductTotal[] {
  const totals = new Map<string, ProductTotal>()
  for (const r of rows) {
    const key = `${r.productId}|${r.quantity.unit}`
    const total = totals.get(key)
    if (total) total.quantity = { ...total.quantity, amount: Math.round((total.quantity.amount + r.quantity.amount) * 1000) / 1000 }
    else totals.set(key, { productId: r.productId, productName: r.productName, quantity: { ...r.quantity } })
  }
  return [...totals.values()].sort((a, b) => b.quantity.amount - a.quantity.amount || a.productName.localeCompare(b.productName, 'pt'))
}
