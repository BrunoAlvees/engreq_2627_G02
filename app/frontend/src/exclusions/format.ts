import type { ExcludedInComposition, ProductRef } from './api.ts'

// US9, AC3: "Cebola: Luisa Marques (em vez: Cenoura), Ana Costa": who prefers not to receive each product of a
// composition, with the substitutes they accept. `instead` is the translated "em vez: {list}".
export function formatExcluded(excluded: ExcludedInComposition[], instead: (list: string) => string): string {
  return excluded
    .map((e) => `${e.product.name}: ${e.coProducers.map((c) => c.name + substitutes(c.substitutes, instead)).join(', ')}`)
    .join(' · ')
}

// "Cebola (em vez: Cenoura) · Abóbora": one co-producer's exclusions on one line (delivery screen, US6).
export function formatOwnExclusions(excluded: { product: ProductRef; substitutes: ProductRef[] }[], instead: (list: string) => string): string {
  return excluded.map((e) => e.product.name + substitutes(e.substitutes, instead)).join(' · ')
}

const substitutes = (list: ProductRef[], instead: (list: string) => string) =>
  list.length === 0 ? '' : ` (${instead(list.map((p) => p.name).join(', '))})`
