import type { Me } from './api.ts'

// Task T7, AC6 (professor 16/12; Q-T7-5 provisional): a person who belongs to more than one AMAP (as manager or
// co-producer) uses one at a time. The application opens on the last AMAP used (kept in this browser); the AMAP is
// shown in the menu and can be changed there. With one AMAP there is nothing to choose.
// Each screen sees only that AMAP: App passes the screens a "who am I" narrowed to it (scopedTo), so a manager of two
// AMAPs sees one at a time, and a co-producer of two sees only the periods of the one in use.

export interface AmapRef {
  id: string
  name: string
}

// Every AMAP the person belongs to, once each, by name.
export function amapsOf(me: Me): AmapRef[] {
  const all = new Map<string, AmapRef>()
  for (const a of [...me.managedAmaps, ...me.coProducerOf, ...(me.formerCoProducerOf ?? [])]) all.set(a.id, a)
  return [...all.values()].sort((a, b) => a.name.localeCompare(b.name))
}

// The AMAP in use: the one chosen last if the person still belongs to it, otherwise the first one.
export function pickAmap(me: Me, lastUsedId: string | null): AmapRef | undefined {
  const options = amapsOf(me)
  return options.find((a) => a.id === lastUsedId) ?? options[0]
}

// The person's roles in that AMAP only (farm and FAIR roles do not belong to an AMAP and stay as they are).
export function scopedTo(me: Me, amap: AmapRef | undefined): Me {
  if (!amap) return me
  return {
    ...me,
    managedAmaps: me.managedAmaps.filter((a) => a.id === amap.id),
    coProducerOf: me.coProducerOf.filter((a) => a.id === amap.id),
    formerCoProducerOf: me.formerCoProducerOf?.filter((a) => a.id === amap.id),
  }
}

const KEY = 'fairamap.amap'

export function lastUsedAmapId(): string | null {
  try {
    return localStorage.getItem(KEY)
  } catch {
    return null
  }
}

export function rememberAmap(id: string) {
  try {
    localStorage.setItem(KEY, id)
  } catch {
    // private mode: the choice lasts until the page is closed
  }
}
