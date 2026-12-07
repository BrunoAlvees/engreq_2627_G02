import { createContext, useContext } from 'react'

// Interface in European Portuguese and English (TP1 NFR-13), with a switch in the menu (layout/AppShell.tsx).
// No library: each screen keeps its own texts in both languages (see subscriptionPeriods/messages.ts).
export type Lang = 'pt' | 'en'
export const LANGS: Lang[] = ['pt', 'en']

export const LanguageContext = createContext<{ lang: Lang; setLang: (lang: Lang) => void }>({
  lang: 'pt',
  setLang: () => {},
})

export function useLanguage() {
  return useContext(LanguageContext)
}

// Texts of one screen in both languages; English must have the same keys as Portuguese.
export type Messages<K extends string> = Record<Lang, Record<K, string>>

// t('key', { name: 'BioGoods' }) replaces {name} in the text.
export function useT<K extends string>(messages: Messages<K>) {
  const { lang } = useLanguage()
  return (key: K, vars: Record<string, string | number> = {}) =>
    messages[lang][key].replace(/\{(\w+)\}/g, (_, name: string) => String(vars[name] ?? ''))
}

// Locale for month and weekday names; dates themselves stay dd/mm/yyyy in both languages (NFR-14).
export const locale = (lang: Lang) => (lang === 'pt' ? 'pt-PT' : 'en-GB')
