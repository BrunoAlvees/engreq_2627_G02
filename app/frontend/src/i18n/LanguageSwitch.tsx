import { Tabs } from '../ui'
import { type Lang, LANGS, useLanguage } from './language.ts'
import './languageSwitch.css'

// PT / EN switch for the page header of every screen (TP1 NFR-13).
export default function LanguageSwitch() {
  const { lang, setLang } = useLanguage()
  return (
    <div className="lang-switch" aria-label={lang === 'pt' ? 'Idioma' : 'Language'}>
      <Tabs<Lang> value={lang} onChange={setLang} options={LANGS.map((l) => ({ value: l, label: l.toUpperCase() }))} />
    </div>
  )
}
