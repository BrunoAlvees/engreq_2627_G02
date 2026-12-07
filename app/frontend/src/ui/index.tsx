// Base components of the FAIR-AMAP interface (look and feel of the TP1 mockups).
// Build every screen with these; content and fields come from the domain model, not the mockups.
import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from 'react'
import { BarChart3, CalendarDays, ClipboardList, Euro, ShoppingBasket, Truck } from 'lucide-react'
import './ui.css'

export type Role = 'producer' | 'manager' | 'coproducer'

export interface NavItem { id: string; label: string; icon?: ReactNode }

// Menus per role, following the mockups (D05 producer, D07/D14 management, M05 co-producer).
// Add an item only when a user story needs the screen.
export const NAV: Record<Role, { area: string; items: NavItem[] }> = {
  producer: { area: 'Área do produtor', items: [
    { id: 'catalogue', label: 'Cabaz e catálogo', icon: <ShoppingBasket size={20} /> },
    { id: 'offer', label: 'Oferta do período', icon: <CalendarDays size={20} /> },
    { id: 'deliveries', label: 'Entregas', icon: <Truck size={20} /> },
  ] },
  manager: { area: 'Gestão da AMAP', items: [
    { id: 'periods', label: 'Períodos de subscrição', icon: <CalendarDays size={20} /> },
    { id: 'accounts', label: 'Contas e pagamentos', icon: <Euro size={20} /> },
    { id: 'kpis', label: 'Indicadores', icon: <BarChart3 size={20} /> },
  ] },
  coproducer: { area: 'Área do coprodutor', items: [
    { id: 'subscribe', label: 'Subscrever', icon: <ShoppingBasket size={20} /> },
    { id: 'my-subscriptions', label: 'As minhas subscrições', icon: <ClipboardList size={20} /> },
  ] },
}

export function AppShell(props: {
  role: Role; active: string; onNavigate: (id: string) => void
  user: { name: string; detail: string }; children: ReactNode
}) {
  const initials = props.user.name.split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase()
  return (
    <div className="ui-shell">
      <aside className="ui-sidebar">
        <div className="ui-brand"><span className="ui-brand-logo" aria-hidden><ShoppingBasket size={24} color="#2e4a1e" /></span>FAIR-AMAP</div>
        <nav className="ui-nav">
          {NAV[props.role].items.map((item) => (
            <button key={item.id} className={item.id === props.active ? 'is-active' : undefined}
              onClick={() => props.onNavigate(item.id)}>
              <span aria-hidden>{item.icon}</span>{item.label}
            </button>
          ))}
        </nav>
        <div className="ui-user">
          <span className="ui-avatar">{initials}</span>
          <div>{props.user.name}<small>{props.user.detail}</small></div>
        </div>
      </aside>
      <main className="ui-main">{props.children}</main>
    </div>
  )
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
export function Table(props: { columns: string[]; children: ReactNode }) {
  return (
    <div className="ui-table-wrap">
      <table className="ui-table">
        <thead><tr>{props.columns.map((c) => <th key={c}>{c}</th>)}</tr></thead>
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

// Money in euro cents (domain type Money) shown as "32,00 €".
export function formatMoney(cents: number) {
  return (cents / 100).toLocaleString('pt-PT', { style: 'currency', currency: 'EUR' })
}

// ISO date (yyyy-mm-dd) shown as dd/mm/yyyy (NFR-14).
export function formatDate(iso: string) {
  const [y, m, d] = iso.slice(0, 10).split('-')
  return `${d}/${m}/${y}`
}
