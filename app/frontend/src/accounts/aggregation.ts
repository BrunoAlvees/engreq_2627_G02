// US5 Sprint 2 (account aggregation): small helpers of the screen, kept apart so they can be tested.

// An amount typed by the manager ("15", "15,5", "15.50") in euro cents; null when it is not a positive amount
// with at most two decimals.
export function parseCents(text: string): number | null {
  const t = text.trim().replace(',', '.')
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null
  const cents = Math.round(Number(t) * 100)
  return cents > 0 ? cents : null
}

// The amount suggested in the form: what is still to pay (co-producer) or to receive (producer); empty if nothing.
export function suggestedAmount(balanceCents: number, lang: 'pt' | 'en'): string {
  if (balanceCents <= 0) return ''
  const text = (balanceCents / 100).toFixed(2)
  return lang === 'pt' ? text.replace('.', ',') : text
}

// AC14: how many payments aggregation saves in the period (never negative).
export function paymentsSaved(counts: { withAggregation: number; withoutAggregation: number }): number {
  return Math.max(0, counts.withoutAggregation - counts.withAggregation)
}
