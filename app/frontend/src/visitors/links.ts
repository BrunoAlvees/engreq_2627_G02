import { isRegion, type Region } from './regions.ts'

// US10 addresses, before sign-in: /amaps (?region=PORTO) lists the active AMAPs; /amaps/<id> shows one AMAP's offer.
// AC7: "Quero aderir" opens /join?join=<id> (T7): after signing in or creating an account, the joining request for that
// AMAP is ready to send. (?amap= is already the AMAP in use, T7 AC6, so another name is used.)
export type VisitorPage = { kind: 'list'; region: Region | undefined } | { kind: 'amap'; id: string }

export function visitorPage(path: string, search: string): VisitorPage {
  const id = path.match(/^\/amaps\/([^/]+)\/?$/)?.[1]
  if (id) {
    try {
      return { kind: 'amap', id: decodeURIComponent(id) }
    } catch {
      return { kind: 'amap', id } // a broken %-escape: the API answers 404 instead of a blank page (code review)
    }
  }
  const region = new URLSearchParams(search).get('region')
  return { kind: 'list', region: isRegion(region) ? region : undefined }
}

// /amaps or /amaps/<id> only (code review: /amaps/a/b is not a page of this screen)
export const isVisitorPath = (path: string) => /^\/amaps(\/[^/]+)?\/?$/.test(path)
export const listLink = (region?: Region) => (region ? `/amaps?region=${region}` : '/amaps')
export const amapLink = (id: string) => `/amaps/${encodeURIComponent(id)}`
export const joinLink = (id: string) => `/join?join=${encodeURIComponent(id)}`
// The AMAP a "Quero aderir" link asked to join (read by the T7 screen /join).
export const amapToJoin = (search: string) => new URLSearchParams(search).get('join') ?? undefined

// What the joining screen does with ?join=<id> once it knows the AMAPs and the person's requests: open the request for
// that AMAP, or say why not (already a member, a request already pending, or an AMAP that is not on the platform).
export type JoinIntent = { open: string } | { notice: 'alreadyMember' | 'alreadyAsked' | 'unknownAmap' } | undefined
export function joinIntent(
  wanted: string | undefined,
  amaps: { id: string }[],
  requests: { amap: { id: string }; status: string }[],
  memberOf: { id: string }[],
): JoinIntent {
  if (!wanted) return undefined
  if (!amaps.some((a) => a.id === wanted)) return { notice: 'unknownAmap' }
  if (memberOf.some((a) => a.id === wanted)) return { notice: 'alreadyMember' }
  if (requests.some((r) => r.amap.id === wanted && r.status === 'PENDING')) return { notice: 'alreadyAsked' }
  return { open: wanted }
}
