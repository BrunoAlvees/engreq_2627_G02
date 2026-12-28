import type { Lang } from '../i18n/language.ts'
import type { Role } from '../ui'

// The moment a notification was sent, in Portugal's time (NFR-14: dd/mm/yyyy), with the hour.
export const sentAt = (iso: string, lang: Lang) =>
  new Intl.DateTimeFormat(lang === 'pt' ? 'pt-PT' : 'en-GB', {
    timeZone: 'Europe/Lisbon', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
  }).format(new Date(iso))

// The screen an email points to (its line "Abrir na plataforma: …"), as a path inside this app: the host is dropped,
// so a stored text can never send the person to another site.
export function linkOf(text: string): string | undefined {
  const address = /^Abrir na plataforma: (https?:\/\/\S+)$/m.exec(text)?.[1]
  if (!address) return undefined
  const url = new URL(address)
  return `/${url.pathname.replace(/^\/+/, '')}${url.search}`
}

// T8: every signed-in person has the screen; its menu is the one of the person's main role (the same order as the
// first screen, session/screens.ts). A person without any role sees the co-producer menu with "Join" (T7, AC8).
export function shellRole(me: { managedAmaps: unknown[]; farms: unknown[]; coProducerOf: unknown[]; fairAdministrator: boolean }): Role {
  if (me.fairAdministrator && me.managedAmaps.length === 0 && me.farms.length === 0 && me.coProducerOf.length === 0) return 'admin'
  if (me.managedAmaps.length > 0) return 'manager'
  if (me.farms.length > 0) return 'producer'
  return 'coproducer'
}
