import { describe, expect, it } from 'vitest'
import { formatExcluded, formatOwnExclusions } from './format.ts'

// US9, AC3: the farm reads who prefers not to receive a product of a composition, and what can come instead.
describe('formatExcluded and formatOwnExclusions', () => {
  const onion = { id: 'o', name: 'Cebola' }
  const carrot = { id: 'c', name: 'Cenoura' }
  const pumpkin = { id: 'p', name: 'Abóbora' }
  const instead = (list: string) => `em vez: ${list}`

  it('names each product with the co-producers and their substitutes', () => {
    const text = formatExcluded([
      { product: onion, coProducers: [{ id: '1', name: 'Ana Costa', substitutes: [] }, { id: '2', name: 'Luisa Marques', substitutes: [carrot, pumpkin] }] },
      { product: pumpkin, coProducers: [{ id: '2', name: 'Luisa Marques', substitutes: [] }] },
    ], instead)
    expect(text).toBe('Cebola: Ana Costa, Luisa Marques (em vez: Cenoura, Abóbora) · Abóbora: Luisa Marques')
  })

  it('writes one co-producer’s exclusions on one line, in English too', () => {
    const excluded = [{ product: onion, substitutes: [carrot] }, { product: pumpkin, substitutes: [] }]
    expect(formatOwnExclusions(excluded, instead)).toBe('Cebola (em vez: Cenoura) · Abóbora')
    expect(formatOwnExclusions(excluded, (l) => `instead: ${l}`)).toBe('Cebola (instead: Cenoura) · Abóbora')
  })
})
