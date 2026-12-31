// Base components of the FAIR-AMAP interface (look and feel of the TP1 mockups).
// Build every screen with these; content and fields come from the domain model, not the mockups.
import { type ButtonHTMLAttributes, Fragment, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, useContext, useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { BarChart3, Bell, Building2, CalendarDays, ClipboardList, CreditCard, Handshake, House, Layers, LogOut, Menu, Package, PanelLeftClose, PanelLeftOpen, Search, ShoppingBasket, Sprout, Tag, Truck, UserCog, Users, Wallet } from 'lucide-react'
import { type Lang, useLanguage } from '../i18n/language.ts'
import LanguageSwitch from '../i18n/LanguageSwitch.tsx'
import { ShellSession } from './shellSession.ts'
import { menuGroups } from './menu.ts'
import './ui.css'

export type Role = 'producer' | 'manager' | 'coproducer' | 'admin'

// Labels in Portuguese and English (TP1 NFR-13); the sidebar follows the language chosen on the screen.
// `path`: the address of the screen (see App.tsx). An item without a path is a screen not built yet: it is shown
// disabled, marked "soon", so the menu never has a button that does nothing.
export interface NavItem { id: string; label: Record<Lang, string>; icon?: ReactNode; path?: string }

// Menus per role, following the mockups (D05 producer, D07/D14 management, M05 co-producer).
// Add an item only when a user story needs the screen.
export const NAV: Record<Role, { area: Record<Lang, string>; items: NavItem[] }> = {
  producer: { area: { pt: 'A minha quinta', en: 'My farm' }, items: [
    { id: 'catalogue', label: { pt: 'Cabaz e catálogo', en: 'Basket and catalogue' }, path: '/catalogue', icon: <Package size={20} /> },
    { id: 'offer', label: { pt: 'Oferta do período', en: 'Period offer' }, path: '/offer', icon: <Tag size={20} /> },
    { id: 'compositions', label: { pt: 'Composição dos cabazes', en: 'Basket composition' }, path: '/compositions', icon: <Layers size={20} /> },
    { id: 'deliveries', label: { pt: 'Entregas', en: 'Deliveries' }, path: '/deliveries', icon: <Truck size={20} /> },
    // T7: the farm's AMAPs (apply, answer invitations; AC13, AC14) and its people and roles (AC12, AC15 to AC17)
    { id: 'farm-amaps', label: { pt: 'AMAP da quinta', en: 'The farm’s AMAPs' }, path: '/farm-amaps', icon: <Handshake size={20} /> },
    { id: 'farm-people', label: { pt: 'Pessoas e papéis', en: 'People and roles' }, path: '/farm-people', icon: <UserCog size={20} /> },
  ] },
  manager: { area: { pt: 'AMAP', en: 'AMAP' }, items: [
    { id: 'periods', label: { pt: 'Períodos de subscrição', en: 'Subscription periods' }, path: '/periods', icon: <CalendarDays size={20} /> },
    // FR-08: the farms of the AMAP (applications, invitations, contacts)
    { id: 'farms', label: { pt: 'Quintas', en: 'Farms' }, path: '/farms', icon: <Sprout size={20} /> },
    { id: 'payments', label: { pt: 'Pagamentos dos coprodutores', en: 'Co-producer payments' }, path: '/payments', icon: <CreditCard size={20} /> },
    { id: 'accounts', label: { pt: 'Contas e pagamentos', en: 'Accounts and payments' }, path: '/accounts', icon: <Wallet size={20} /> },
    { id: 'kpis', label: { pt: 'Indicadores', en: 'Indicators' }, path: '/kpis', icon: <BarChart3 size={20} /> },
    // T7: joining requests and co-producers (AC3, AC4, AC7)
    { id: 'members', label: { pt: 'Coprodutores', en: 'Co-producers' }, path: '/members', icon: <Users size={20} /> },
  ] },
  // FAIR administrator (task T6): AMAPs and farms on the platform.
  admin: { area: { pt: 'Administração FAIR', en: 'FAIR administration' }, items: [
    { id: 'admin', label: { pt: 'AMAP e quintas', en: 'AMAPs and farms' }, path: '/admin', icon: <Building2 size={20} /> },
  ] },
  coproducer: { area: { pt: 'As minhas compras', en: 'My shopping' }, items: [
    { id: 'subscribe', label: { pt: 'Subscrever', en: 'Subscribe' }, path: '/coproducer', icon: <ShoppingBasket size={20} /> },
    { id: 'my-subscriptions', label: { pt: 'As minhas subscrições', en: 'My subscriptions' }, path: '/coproducer/mine', icon: <ClipboardList size={20} /> },
    // T7: find an AMAP and ask to join it (AC2, AC5, AC8)
    { id: 'join', label: { pt: 'Aderir a uma AMAP', en: 'Join an AMAP' }, path: '/join', icon: <Search size={20} /> },
  ] },
}

// T8 (AC4, AC6): every signed-in person has their notifications, in the menu of each role.
const NOTIFICATIONS: NavItem = { id: 'notifications', label: { pt: 'Notificações', en: 'Notifications' }, path: '/notifications', icon: <Bell size={20} /> }
for (const role of Object.keys(NAV) as Role[]) NAV[role].items.push(NOTIFICATIONS)
// What needs doing now: first in the menu of everyone with a role in an AMAP or a farm.
const HOME: NavItem = { id: 'home', label: { pt: 'Início', en: 'Home' }, path: '/', icon: <House size={20} /> }
for (const role of ['producer', 'manager', 'coproducer'] as const) NAV[role].items.unshift(HOME)

const SOON: Record<Lang, string> = { pt: 'em breve', en: 'soon' }
const SIGN_OUT: Record<Lang, string> = { pt: 'Sair', en: 'Sign out' }
const EXPAND: Record<Lang, string> = { pt: 'Abrir o menu', en: 'Open the menu' }
const COLLAPSE: Record<Lang, string> = { pt: 'Recolher o menu', en: 'Collapse the menu' }
const AMAP_IN_USE: Record<Lang, string> = { pt: 'AMAP em uso', en: 'AMAP in use' }

// The menu starts open, with the names (28/12: icons alone did not say what each one does); collapsing it is kept in
// the browser. It stays the height of the window while the page scrolls. On a phone it is the bar at the top.
const SIDEBAR_KEY = 'fairamap.sidebar'
function useSidebarOpen(): [boolean, () => void] {
  const [open, setOpen] = useState(() => {
    try {
      return localStorage.getItem(SIDEBAR_KEY) !== 'closed'
    } catch {
      return true
    }
  })
  const toggle = () =>
    setOpen((o) => {
      try {
        localStorage.setItem(SIDEBAR_KEY, o ? 'closed' : 'open')
      } catch {
        // private mode: the choice lasts until the page is closed
      }
      return !o
    })
  return [open, toggle]
}

// Without onNavigate, a menu item opens its screen's address (path); the /ui style guide passes its own.
// `only` (task T7): show only these items of the role's menu (a person who is not a co-producer yet sees "Join").
export function AppShell(props: {
  role: Role; active: string; onNavigate?: (id: string) => void; only?: string[]
  user: { name: string; detail: string }; children: ReactNode
}) {
  const { lang } = useLanguage()
  const session = useContext(ShellSession)
  const navigate = (item: NavItem) => {
    if (props.onNavigate) props.onNavigate(item.id)
    else if (item.path && item.id !== props.active) window.location.assign(item.path)
  }
  const initials = props.user.name.split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase()
  const [open, toggle] = useSidebarOpen()
  const [menu, setMenu] = useState(false) // the menu of a phone
  return (
    <div className={`ui-shell ${open ? '' : 'is-collapsed'}`}>
      <aside className="ui-sidebar">
        <div className="ui-brand">
          <img className="ui-brand-logo" src="/logo.png" alt="" width={44} height={44} />
          <span className="ui-label">FAIR-AMAP</span>
        </div>
        <button className="ui-sidebar-toggle" onClick={toggle} aria-expanded={open}
          aria-label={open ? COLLAPSE[lang] : EXPAND[lang]} title={open ? COLLAPSE[lang] : EXPAND[lang]}>
          {open ? <PanelLeftClose size={20} aria-hidden /> : <PanelLeftOpen size={20} aria-hidden />}
        </button>
        <button type="button" className="ui-menu-button" aria-expanded={menu} onClick={() => setMenu((m) => !m)}>
          <Menu size={18} aria-hidden />Menu
        </button>
        <nav className={`ui-nav ${menu ? 'is-open' : ''}`} aria-label={lang === 'pt' ? 'Menu principal' : 'Main menu'}>
          {menuGroups(NAV, props.role, { held: session?.menu?.roles, canOpen: session?.menu?.canOpen, only: props.only }).map((group, g) => (
          <Fragment key={group.role ?? g}>
          {group.role && <span className="ui-nav-area ui-label">{NAV[group.role].area[lang]}</span>}
          {group.items.map((item) => {
            const soon = !props.onNavigate && !item.path
            // collapsed, the name is the tooltip and the accessible name of the icon button
            const title = soon ? `${item.label[lang]} (${SOON[lang]})` : item.label[lang]
            return (
              <button key={item.id} className={item.id === props.active ? 'is-active' : undefined}
                aria-current={item.id === props.active ? 'page' : undefined} title={open ? undefined : title}
                disabled={soon} onClick={() => navigate(item)}>
                <span aria-hidden>{item.icon}</span><span className="ui-label">{item.label[lang]}</span>
                {soon && <small className="ui-nav-soon ui-label">{SOON[lang]}</small>}
              </button>
            )
          })}
          </Fragment>
          ))}
        </nav>
        <div className="ui-user" title={open ? undefined : `${props.user.name} · ${props.user.detail}`}>
          <span className="ui-avatar">{initials}</span>
          <div className="ui-label">{props.user.name}<small>{props.user.detail}</small></div>
        </div>
        {session && (
          <button className="ui-signout" onClick={session.signOut} title={open ? undefined : SIGN_OUT[lang]}>
            <LogOut size={18} aria-hidden className="ui-signout-icon" /><span className="ui-label">{SIGN_OUT[lang]}</span>
          </button>
        )}
      </aside>
      <main className="ui-main">
        {/* The bar at the top of every screen: the AMAP in use, when there is one, and the language (NFR-13). */}
        <div className="ui-amap">
          {session?.amap && (
            <>
              <span>{AMAP_IN_USE[lang]}:</span>
              {session.amap.options.length > 1 ? (
                <select aria-label={AMAP_IN_USE[lang]} value={session.amap.current.id} onChange={(e) => session.amap?.change(e.target.value)}>
                  {session.amap.options.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                </select>
              ) : (
                <strong>{session.amap.current.name}</strong>
              )}
            </>
          )}
          <LanguageSwitch />
        </div>
        {props.children}
      </main>
    </div>
  )
}

// A picture that does not load shows a placeholder instead of the browser's broken image.
document.addEventListener('error', (e) => {
  const img = e.target
  if (img instanceof HTMLImageElement && !img.dataset.missing) {
    img.dataset.missing = 'true'
    img.src = '/sem-imagem.svg'
  }
}, true)

// A form or detail that takes the place of the page's content, with a way back: no window over the page (Leonor,
// 30/12). One thing at a time, as before. The page behind stays mounted, so nothing typed or loaded is lost.
// Escape also goes back; focus goes to the first field.
export function Modal(props: { title: string; hint?: string; closeLabel: string; onClose: () => void; children: ReactNode }) {
  const { lang } = useLanguage()
  const titleId = useId()
  const onClose = useRef(props.onClose)
  useEffect(() => {
    onClose.current = props.onClose
  })
  const box = useRef<HTMLElement>(null)
  const [main] = useState(() => document.querySelector('.ui-main'))
  // where the person was: read before this view is on the page, because the page behind is hidden then (T7 review)
  const [scroll] = useState(() => window.scrollY)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose.current()
    }
    document.addEventListener('keydown', onKey)
    window.scrollTo(0, 0)
    box.current?.querySelector<HTMLElement>('input, select, textarea')?.focus({ preventScroll: true })
    return () => {
      document.removeEventListener('keydown', onKey)
      window.scrollTo(0, scroll) // this view is already off the page, so the page behind has its height again
    }
  }, [scroll])
  const view = (
    <section ref={box} className="ui-view" aria-labelledby={titleId}>
      <button type="button" className="ui-view-back" onClick={props.onClose}>
        <span aria-hidden="true">←</span> {lang === 'pt' ? 'Voltar' : 'Back'}
      </button>
      <div>
        <h2 id={titleId}>{props.title}</h2>
        {props.hint && <p className="ui-view-hint">{props.hint}</p>}
      </div>
      {props.children}
    </section>
  )
  return main ? createPortal(view, main) : view
}

export function PageHeader(props: { eyebrow?: string; title: string; actions?: ReactNode }) {
  return (
    <header className="ui-header">
      <div>
        {props.eyebrow && <div className="ui-eyebrow">{props.eyebrow}</div>}
        <h1>{props.title}</h1>
      </div>
      {props.actions && <div className="ui-actions">{props.actions}</div>}
    </header>
  )
}

export function Button({ variant = 'primary', className, ...rest }:
  ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'link' }) {
  return <button className={`ui-btn ui-btn-${variant} ${className ?? ''}`} {...rest} />
}

export function Card(props: { title?: string; aside?: ReactNode; highlight?: boolean; children: ReactNode }) {
  return (
    <section className={`ui-card ${props.highlight ? 'ui-card-highlight' : ''}`}>
      {(props.title || props.aside) && (
        <div className="ui-card-title">{props.title && <h2>{props.title}</h2>}{props.aside}</div>
      )}
      {props.children}
    </section>
  )
}

export function Badge(props: { tone?: 'success' | 'warning' | 'neutral'; children: ReactNode }) {
  return <span className={`ui-badge ui-badge-${props.tone ?? 'neutral'}`}>{props.children}</span>
}

export function Tabs<T extends string>(props: { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="ui-tabs" role="tablist">
      {props.options.map((o) => (
        <button key={o.value} role="tab" aria-selected={o.value === props.value}
          className={`ui-tab ${o.value === props.value ? 'is-active' : ''}`} onClick={() => props.onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

// Table inside a Card; columns are plain headers, rows are <tr> elements.
// stack: on a phone each row is a block, so its buttons are in sight without scrolling sideways; the cells whose value
// needs its name there have data-label.
// numeric: positions (from 0) of the columns whose values are right-aligned numbers, so the header sits over them.
export function Table(props: { columns: string[]; numeric?: number[]; stack?: boolean; children: ReactNode }) {
  return (
    <div className="ui-table-wrap">
      <table className={`ui-table ${props.stack ? 'ui-table-stack' : ''}`}>
        <thead><tr>{props.columns.map((c, i) => <th key={c} className={props.numeric?.includes(i) ? 'ui-th-num' : undefined}>{c}</th>)}</tr></thead>
        <tbody>{props.children}</tbody>
      </table>
    </div>
  )
}

export function TextField({ label, error, ...rest }: InputHTMLAttributes<HTMLInputElement> & { label: string; error?: string }) {
  return (
    <label className="ui-field">{label}
      <input className="ui-input" {...rest} />
      {error && <span className="ui-field-error">{error}</span>}
    </label>
  )
}

export function SelectField({ label, error, children, ...rest }:
  SelectHTMLAttributes<HTMLSelectElement> & { label: string; error?: string }) {
  return (
    <label className="ui-field">{label}
      <select className="ui-input" {...rest}>{children}</select>
      {error && <span className="ui-field-error">{error}</span>}
    </label>
  )
}

export function Notice(props: { tone?: 'info' | 'error'; children: ReactNode }) {
  return <div className={`ui-notice ${props.tone === 'error' ? 'ui-notice-error' : ''}`} role={props.tone === 'error' ? 'alert' : 'status'}>{props.children}</div>
}

// What happened, over the bottom of the window until it is closed: seen wherever the person is on the page.
export function Toast(props: { tone?: 'info' | 'error'; onClose: () => void; children: ReactNode }) {
  const { lang } = useLanguage()
  return (
    <div className="ui-toast">
      <Notice tone={props.tone}>
        <span>{props.children}</span>
        <Button type="button" variant="link" aria-label={lang === 'pt' ? 'Fechar mensagem' : 'Close message'} onClick={props.onClose}>×</Button>
      </Notice>
    </div>
  )
}

// Money in euro cents (domain type Money) shown as "32,00 €".
export function formatMoney(cents: number) {
  return (cents / 100).toLocaleString('pt-PT', { style: 'currency', currency: 'EUR' })
}

// ISO date (yyyy-mm-dd) shown as dd/mm/yyyy (NFR-14).
export function formatDate(iso: string) {
  const [y, m, d] = iso.slice(0, 10).split('-')
  return `${d}/${m}/${y}`
}
