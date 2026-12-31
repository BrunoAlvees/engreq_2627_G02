import { farmsWith, type Me } from './api.ts'
import { type AmapRef, pickAmap, scopedTo } from './currentAmap.ts'

// Task T6: nothing is shown before sign-in. Then the address picks the screen, if the person's roles allow it:
// /admin → FAIR administrator (AMAPs and farms), /periods → US2, /payments → US4 payments, /accounts → US5 and /kpis → US7 (AMAP Manager), /offer → US3 and
// /compositions → US8 (a farm's people with OFFER), /deliveries → US6 (a farm's people with DELIVERIES), /coproducer → US4 (co-producers), /catalogue → US1 (a farm's people with CATALOGUE), / → home (what needs doing). Otherwise the person's first screen.
// Task T7: /members → joining requests and co-producers (AMAP Manager); /join → find an AMAP and ask to join (anyone
// signed in; the first screen of a person without any role, AC8). /password-reset?token=… works before sign-in (AC9).
// /farm-amaps (the farm applies to or answers an AMAP, AC13, AC14) and /farm-people (its people and roles, AC12, AC15
// to AC17): a farm's people with MEMBERS.
// The AMAP screens show only the AMAP in use (AC6): `me` is narrowed to it (session/currentAmap.ts).
// Task T8: /notifications → the person's notifications (anyone signed in; a manager also sees the AMAP's, AC6).
export type Screen = 'home' | 'admin' | 'periods' | 'farms' | 'payments' | 'accounts' | 'kpis' | 'members' | 'offer' | 'compositions' | 'deliveries' | 'farmAmaps' | 'farmPeople' | 'catalogue' | 'coproducer' | 'join' | 'notifications'

export function screensOf(me: Me): Screen[] {
  const screens: Screen[] = []
  // the home screen (what needs doing) comes first for anyone with a role in an AMAP or a farm
  if (me.managedAmaps.length > 0 || me.farms.length > 0 || me.coProducerOf.length > 0) screens.push('home')
  if (me.fairAdministrator) screens.push('admin')
  if (me.managedAmaps.length > 0) screens.push('periods', 'farms', 'payments', 'accounts', 'kpis', 'members')
  if (farmsWith(me, 'CATALOGUE').length > 0) screens.push('catalogue')
  if (farmsWith(me, 'OFFER').length > 0) screens.push('offer', 'compositions')
  if (farmsWith(me, 'DELIVERIES').length > 0) screens.push('deliveries')
  if (farmsWith(me, 'MEMBERS').length > 0) screens.push('farmAmaps', 'farmPeople')
  if (me.coProducerOf.length > 0 || (me.formerCoProducerOf?.length ?? 0) > 0) screens.push('coproducer')
  screens.push('join', 'notifications')
  return screens
}

// Which menu items this person may open: the screens of their roles. Who left the AMAP keeps "my subscriptions" but
// cannot subscribe any more (T7 review).
export const canOpenPath = (me: Me, path: string): boolean =>
  screensOf(me).includes(requested(path)) && !(path === '/coproducer' && me.coProducerOf.length === 0)

export const PATHS: Record<Screen, string> = { home: '/', admin: '/admin', periods: '/periods', farms: '/farms', payments: '/payments', accounts: '/accounts', kpis: '/kpis', members: '/members', offer: '/offer', compositions: '/compositions', deliveries: '/deliveries', farmAmaps: '/farm-amaps', farmPeople: '/farm-people', catalogue: '/catalogue', coproducer: '/coproducer', join: '/join', notifications: '/notifications' }
export const requested = (path: string): Screen =>
  path.startsWith('/admin') ? 'admin' : path.startsWith('/periods') ? 'periods' : path === '/farms' ? 'farms' : path.startsWith('/payments') ? 'payments' : path.startsWith('/accounts') ? 'accounts' : path.startsWith('/kpis') ? 'kpis' : path.startsWith('/members') ? 'members' : path.startsWith('/offer') ? 'offer' : path.startsWith('/compositions') ? 'compositions' : path.startsWith('/deliveries') ? 'deliveries' : path.startsWith('/farm-amaps') ? 'farmAmaps' : path.startsWith('/farm-people') ? 'farmPeople' : path.startsWith('/coproducer') ? 'coproducer' : path.startsWith('/join') ? 'join' : path.startsWith('/notifications') ? 'notifications' : path.startsWith('/catalogue') ? 'catalogue' : 'home'

// What App shows for this address (pure, so it is tested: session/screens.test.ts). Task T7:
// - AC6: the AMAP in use is the one the link names (?amap=<id>, when the person belongs to it), else the last one used;
//   the screens get "who am I" narrowed to it, so each shows only that AMAP's data;
// - AC8: a person with no role yet (or only a FAIR or farm role without a catalogue) lands on "Join an AMAP".
export function whatToShow(me: Me, path: string, search: string, lastUsedId: string | null): {
  amap: AmapRef | undefined
  me: Me
  screen: Screen
  wanted: Screen
} {
  const fromLink = new URLSearchParams(search).get('amap')
  const amap = pickAmap(me, fromLink && pickAmap(me, fromLink)?.id === fromLink ? fromLink : lastUsedId)
  const inUse = scopedTo(me, amap)
  const allowed = screensOf(inUse)
  const wanted = requested(path)
  return { amap, me: inUse, screen: allowed.includes(wanted) ? wanted : allowed[0], wanted }
}
