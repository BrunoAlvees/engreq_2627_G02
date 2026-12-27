import { describe, expect, it } from 'vitest'
import { amapLink, amapToJoin, isVisitorPath, joinIntent, joinLink, listLink, visitorPage } from './links.ts'
import { regionName } from './regions.ts'

// US10: the public addresses (AC1, AC2, AC3) and "Quero aderir" (AC7).
describe('US10 AC1, AC2, AC3: the public addresses', () => {
  it('/amaps lists the active AMAPs, of a region when ?region= names one on the list', () => {
    expect(visitorPage('/amaps', '')).toEqual({ kind: 'list', region: undefined })
    expect(visitorPage('/amaps', '?region=PORTO')).toEqual({ kind: 'list', region: 'PORTO' })
    expect(visitorPage('/amaps', '?region=Gondomar')).toEqual({ kind: 'list', region: undefined })
    expect(listLink('BRAGA')).toBe('/amaps?region=BRAGA')
    expect(listLink()).toBe('/amaps')
  })

  it('/amaps/<id> is the page of one AMAP; only /amaps paths are public', () => {
    expect(visitorPage(amapLink('a1'), '')).toEqual({ kind: 'amap', id: 'a1' })
    expect(isVisitorPath('/amaps')).toBe(true)
    expect(isVisitorPath('/amaps/a1')).toBe(true)
    expect(isVisitorPath('/admin')).toBe(false)
    expect(isVisitorPath('/amapsx')).toBe(false)
    expect(isVisitorPath('/amaps/a1/extra')).toBe(false)
    expect(visitorPage('/amaps/%E0', '')).toEqual({ kind: 'amap', id: '%E0' }) // broken escape: no crash
  })

  it('region names in Portuguese, and in English where they have one', () => {
    expect(regionName('BRAGANCA', 'pt')).toBe('Bragança')
    expect(regionName('LISBOA', 'en')).toBe('Lisbon')
    expect(regionName('PORTO', 'en')).toBe('Porto')
  })
})

describe('US10 AC7: "Quero aderir" starts the joining request', () => {
  it('links to the T7 joining screen with the AMAP, which reads it back', () => {
    expect(joinLink('a1')).toBe('/join?join=a1')
    expect(amapToJoin('?join=a1')).toBe('a1')
    expect(amapToJoin('')).toBeUndefined()
  })

  it('the joining screen opens the request for that AMAP, or says why not', () => {
    const amaps = [{ id: 'a1' }, { id: 'a2' }, { id: 'a3' }]
    const requests = [{ amap: { id: 'a2' }, status: 'PENDING' }, { amap: { id: 'a3' }, status: 'REJECTED' }]
    const memberOf = [{ id: 'a1' }]
    expect(joinIntent(undefined, amaps, requests, memberOf)).toBeUndefined()
    expect(joinIntent('a3', amaps, requests, memberOf)).toEqual({ open: 'a3' }) // a rejected request may be asked again
    expect(joinIntent('a1', amaps, requests, memberOf)).toEqual({ notice: 'alreadyMember' })
    expect(joinIntent('a2', amaps, requests, memberOf)).toEqual({ notice: 'alreadyAsked' })
    expect(joinIntent('gone', amaps, requests, memberOf)).toEqual({ notice: 'unknownAmap' })
  })
})
