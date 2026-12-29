import { Tabs } from '../ui'
import { type Lang, LANGS, useLanguage } from './language.ts'
import './languageSwitch.css'

// PT / EN switch (TP1 NFR-13): in the top bar of every screen (AppShell) and on the screens without a menu.
export default function LanguageSwitch() {
  const { lang, setLang } = useLanguage()
  return (
    <div className="lang-switch" aria-label={lang === 'pt' ? 'Idioma' : 'Language'}>
      <Tabs<Lang> value={lang} onChange={setLang} options={LANGS.map((l) => ({ value: l, label: l.toUpperCase() }))} />
    </div>
  )
}
