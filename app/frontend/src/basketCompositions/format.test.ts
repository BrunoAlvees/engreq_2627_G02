import { describe, expect, it } from 'vitest'
import { formatComposition, formatQuantity } from './format.ts'

// US8, AC4: the co-producer reads the composition of each basket delivery in their language.
describe('formatQuantity and formatComposition', () => {
  it('writes the amount with the decimal comma in Portuguese and the unit in the singular or plural', () => {
    expect(formatQuantity({ amount: 1.5, unit: 'KG' }, 'pt')).toBe('1,5 kg')
    expect(formatQuantity({ amount: 1.5, unit: 'KG' }, 'en')).toBe('1.5 kg')
    expect(formatQuantity({ amount: 2, unit: 'DOZEN' }, 'pt')).toBe('2 dúzias')
    expect(formatQuantity({ amount: 1, unit: 'BUNCH' }, 'en')).toBe('1 bunch')
  })

  it('puts the products of a composition on one line', () => {
    const lines = [
      { productName: 'Batata', quantity: { amount: 1.5, unit: 'KG' } },
      { productName: 'Alface', quantity: { amount: 2, unit: 'UNIT' } },
    ]
    expect(formatComposition(lines, 'pt')).toBe('Batata 1,5 kg · Alface 2 unidades')
    expect(formatComposition(lines, 'en')).toBe('Batata 1.5 kg · Alface 2 units')
  })
})
