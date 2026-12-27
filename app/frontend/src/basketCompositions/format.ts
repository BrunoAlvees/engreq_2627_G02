import type { Lang } from '../i18n/language.ts'
import type { Quantity } from './api.ts'

// "1,5 kg" / "1.5 kg", "2 dúzias" / "2 dozen": a quantity in its unit, in the screen's language (NFR-13, NFR-14).
const UNITS: Record<Lang, Record<string, [string, string]>> = {
  pt: { KG: ['kg', 'kg'], G: ['g', 'g'], L: ['L', 'L'], ML: ['mL', 'mL'], UNIT: ['unidade', 'unidades'], DOZEN: ['dúzia', 'dúzias'], BUNCH: ['molho', 'molhos'] },
  en: { KG: ['kg', 'kg'], G: ['g', 'g'], L: ['L', 'L'], ML: ['mL', 'mL'], UNIT: ['unit', 'units'], DOZEN: ['dozen', 'dozen'], BUNCH: ['bunch', 'bunches'] },
}

// The unit's name in the plural ("kg", "dúzias"), next to a quantity being typed.
export function unitName(unit: string, lang: Lang): string {
  return UNITS[lang][unit]?.[1] ?? unit.toLowerCase()
}

export function formatQuantity(q: Quantity, lang: Lang): string {
  const [one, many] = UNITS[lang][q.unit] ?? [q.unit.toLowerCase(), q.unit.toLowerCase()]
  return `${q.amount.toLocaleString(lang === 'pt' ? 'pt-PT' : 'en-GB', { maximumFractionDigits: 3 })} ${q.amount === 1 ? one : many}`
}

// "Batata 1,5 kg · Cenoura 1 kg": a composition on one line.
export function formatComposition(lines: { productName: string; quantity: Quantity }[], lang: Lang): string {
  return lines.map((l) => `${l.productName} ${formatQuantity(l.quantity, lang)}`).join(' · ')
}
