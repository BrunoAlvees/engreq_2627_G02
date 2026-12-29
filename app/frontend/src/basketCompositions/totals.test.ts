import { describe, expect, it } from 'vitest'
import { sumByProduct } from './totals.ts'

const row = (date: string, productId: string, amount: number, unit = 'KG') =>
  ({ deliveryDate: { id: date, date }, productId, productName: productId, quantity: { amount, unit } })

describe('AC12 the delivered quantities of several periods are added per product', () => {
  it('adds the same product and unit, keeps other units apart, largest first', () => {
    const rows = [row('2027-01-12', 'Batata', 1.1), row('2027-07-06', 'Batata', 2.2), row('2027-01-12', 'Ovos', 2, 'DOZEN'), row('2027-07-06', 'Cenoura', 5)]
    expect(sumByProduct(rows).map((t) => [t.productName, t.quantity.amount, t.quantity.unit]))
      .toEqual([['Cenoura', 5, 'KG'], ['Batata', 3.3, 'KG'], ['Ovos', 2, 'DOZEN']])
    expect(rows[0].quantity.amount).toBe(1.1) // the rows are not changed
  })
})
