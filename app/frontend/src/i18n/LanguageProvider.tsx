import { type ReactNode, useEffect, useState } from 'react'
import { type Lang, LanguageContext } from './language.ts'

// Portuguese by default (pilot AMAP in Porto; the TP1 mockups are in Portuguese). The choice is kept in the browser.
const STORAGE_KEY = 'fair-amap.lang'

export default function LanguageProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(() => (localStorage.getItem(STORAGE_KEY) === 'en' ? 'en' : 'pt'))

  // Screen readers and the browser's date pickers follow the page language.
  useEffect(() => {
    document.documentElement.lang = lang === 'pt' ? 'pt-PT' : 'en'
  }, [lang])

  const setLang = (next: Lang) => {
    localStorage.setItem(STORAGE_KEY, next)
    setLangState(next)
  }
  return <LanguageContext.Provider value={{ lang, setLang }}>{children}</LanguageContext.Provider>
}
