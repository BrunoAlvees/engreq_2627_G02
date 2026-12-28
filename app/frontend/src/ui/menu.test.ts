import { describe, expect, it } from 'vitest'
import { menuGroups } from './menu.ts'

const item = (id: string) => ({ id, path: `/${id}` })
const nav = {
  producer: { items: [item('home'), item('catalogue'), item('offer'), item('notifications')] },
  coproducer: { items: [item('home'), item('subscribe'), item('notifications')] },
}
const ids = (groups: { role?: string; items: { id: string }[] }[]) => groups.map((g) => [g.role, g.items.map((i) => i.id)])

describe('menu of a person with several roles', () => {
  it('shows every role, with home once at the top and notifications once at the end', () => {
    expect(ids(menuGroups(nav, 'producer', { held: ['coproducer', 'producer'] }))).toEqual([
      [undefined, ['home']], ['producer', ['catalogue', 'offer']], ['coproducer', ['subscribe']], [undefined, ['notifications']],
    ])
  })

  it('has no heading with a single role and hides screens the person cannot open', () => {
    expect(ids(menuGroups(nav, 'producer', { held: ['producer'], canOpen: (p) => p !== '/offer' }))).toEqual([
      [undefined, ['home']], [undefined, ['catalogue']], [undefined, ['notifications']],
    ])
  })

  it('without any role shows only the allowed items of the current menu', () => {
    expect(ids(menuGroups(nav, 'coproducer', { held: [], only: ['notifications'] }))).toEqual([[undefined, ['notifications']]])
  })
})

describe('a person who is not a co-producer yet can still join', () => {
  const withJoin = {
    producer: { items: [item('offer'), item('notifications')] },
    coproducer: { items: [item('subscribe'), item('join'), item('notifications')] },
  }

  it('offers "join" to a farm person, once also for one who already buys', () => {
    expect(ids(menuGroups(withJoin, 'producer', { held: ['producer'] }))).toEqual([
      [undefined, ['offer']], [undefined, ['join', 'notifications']],
    ])
    const both = menuGroups(withJoin, 'producer', { held: ['producer', 'coproducer'] })
    expect(both.flatMap((g) => g.items).filter((i) => i.id === 'join')).toHaveLength(1)
  })
})
