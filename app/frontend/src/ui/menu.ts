// Which items the menu shows. A person can have several roles (e.g. co-producer and farm): the menu then has one
// group per role, so no screen of theirs is left without a button. Pure, so it is tested (menu.test.ts).
interface Item { id: string; path?: string }
export interface MenuGroup<R, I> { role?: R; items: I[] } // role: heading of the group (only with several roles)

const COMMON_FIRST = 'home'
const COMMON_LAST = 'notifications'

export function menuGroups<R extends string, I extends Item>(
  nav: Record<R, { items: I[] }>,
  current: R,
  options: { held?: R[]; canOpen?: (path: string) => boolean; only?: string[] } = {},
): MenuGroup<R, I>[] {
  const held = (Object.keys(nav) as R[]).filter((r) => options.held?.includes(r)) // always in the same order
  // no session (the /ui style guide) or no role yet: the current screen's menu
  if (held.length === 0) return [{ items: nav[current].items.filter((i) => !options.only || options.only.includes(i.id)) }]

  const open = (i: I) => !options.canOpen || !i.path || options.canOpen(i.path)
  const all = held.flatMap((r) => nav[r].items)
  const common = (id: string) => all.filter((i) => i.id === id && open(i)).slice(0, 1)
  const groups: MenuGroup<R, I>[] = held.map((role) => ({
    role: held.length > 1 ? role : undefined,
    items: nav[role].items.filter((i) => i.id !== COMMON_FIRST && i.id !== COMMON_LAST && open(i)),
  }))
  // whoever is not a co-producer yet (a farm's person, a manager) can still ask to join an AMAP and buy
  const join = held.includes('coproducer' as R)
    ? []
    : (Object.keys(nav) as R[]).flatMap((r) => nav[r].items).filter((i) => i.id === 'join' && open(i)).slice(0, 1)

  return [{ items: common(COMMON_FIRST) }, ...groups, { items: [...join, ...common(COMMON_LAST)] }].filter((g) => g.items.length > 0)
}
