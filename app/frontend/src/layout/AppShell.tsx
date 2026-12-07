import type { ReactNode } from 'react'
import { LANGS, useLanguage } from '../i18n/language.ts'
import './appShell.css'

// Page frame from the TP1 mockups (D07, D14): dark green sidebar with the logo and the menu, content on cream.
// Each user story adds its entry to the menu; only screens that exist are listed.
// The PT / EN switch changes the language of every screen (TP1 NFR-13).
export interface MenuItem {
  label: string
  active?: boolean
}

export default function AppShell(props: { menu: MenuItem[]; footer?: ReactNode; children: ReactNode }) {
  const { lang, setLang } = useLanguage()
  return (
    <div className="shell">
      <aside className="shell-side">
        <div className="shell-brand">
          <img src="/logo.png" alt="" width={44} height={44} />
          <span>FAIR-AMAP</span>
        </div>
        <nav aria-label={lang === 'pt' ? 'Menu principal' : 'Main menu'}>
          {props.menu.map((item) => (
            <a key={item.label} href="#" className={item.active ? 'active' : undefined} aria-current={item.active ? 'page' : undefined}>
              {item.label}
            </a>
          ))}
        </nav>
        <div className="shell-bottom">
          <div className="lang-switch" role="group" aria-label={lang === 'pt' ? 'Idioma' : 'Language'}>
            {LANGS.map((l) => (
              <button key={l} aria-pressed={lang === l} onClick={() => setLang(l)} lang={l === 'pt' ? 'pt-PT' : 'en'}>
                {l === 'pt' ? 'PT' : 'EN'}
              </button>
            ))}
          </div>
          {props.footer && <div className="shell-footer">{props.footer}</div>}
        </div>
      </aside>
      <div className="shell-main">{props.children}</div>
    </div>
  )
}
