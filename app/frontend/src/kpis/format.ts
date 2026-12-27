import { type Lang, locale } from '../i18n/language.ts'

// US7 Sprint 2: how the screen writes a share (K8) and the time co-producers stay (K7), in Portuguese and English.
// value in percent (77.7 → "77,7%" in Portuguese, "77.7%" in English)
export function formatPercent(value: number, lang: Lang): string {
  return (value / 100).toLocaleString(locale(lang), { style: 'percent', maximumFractionDigits: 1 })
}

// K7 is calculated in days; the screen also shows months (an average month: 365.25 ÷ 12 days) to read it at a glance.
export function formatStay(days: number, lang: Lang): string {
  const n = (x: number) => x.toLocaleString(locale(lang), { maximumFractionDigits: 1 })
  const months = Math.round((days / (365.25 / 12)) * 10) / 10
  return lang === 'pt' ? `${n(days)} dias (≈ ${n(months)} meses)` : `${n(days)} days (≈ ${n(months)} months)`
}
