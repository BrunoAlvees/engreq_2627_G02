import { describe, expect, it } from 'vitest'
import type { Me } from './api.ts'
import { canOpenPath, whatToShow } from './screens.ts'

// Task T7: which screen App opens, and with which AMAP (AC6, AC8).
const porto = { id: 'porto', name: 'AMAP Porto' }
const braga = { id: 'braga', name: 'AMAP Braga' }
const person = (roles: Partial<Me>): Me => ({
  person: { id: 'p', name: 'Rita', email: 'rita@example.org' },
  fairAdministrator: false,
  managedAmaps: [],
  coProducerOf: [],
  farms: [],
  ...roles,
})

describe('T7 AC8: a person without any AMAP', () => {
  it('lands on "Join an AMAP" whatever address they open', () => {
    for (const path of ['/', '/coproducer', '/periods', '/members']) {
      expect(whatToShow(person({}), path, '', null)).toMatchObject({ screen: 'join', amap: undefined })
    }
  })

  it('a co-producer opens the home screen first, and can open /coproducer and /join', () => {
    const rita = person({ coProducerOf: [porto] })
    expect(whatToShow(rita, '/', '', null).screen).toBe('home')
    expect(whatToShow(rita, '/coproducer', '', null).screen).toBe('coproducer')
    expect(whatToShow(rita, '/join', '', null).screen).toBe('join')
  })
})

describe('T7 AC6: the AMAP in use decides the screens and their data', () => {
  const rita = person({ managedAmaps: [porto], coProducerOf: [braga] })

  it('the screens get "who am I" narrowed to the AMAP in use', () => {
    const inPorto = whatToShow(rita, '/periods', '', 'porto')
    expect(inPorto).toMatchObject({ screen: 'periods', amap: porto })
    expect(inPorto.me.managedAmaps).toEqual([porto])
    expect(inPorto.me.coProducerOf).toEqual([])
    const inBraga = whatToShow(rita, '/periods', '', 'braga')
    expect(inBraga).toMatchObject({ screen: 'home', amap: braga }) // not a manager in Braga
    expect(inBraga.me.managedAmaps).toEqual([])
  })

  it('a link naming one of the person’s AMAPs makes it the one in use; another AMAP is ignored', () => {
    expect(whatToShow(rita, '/kpis', '?amap=porto', 'braga')).toMatchObject({ screen: 'kpis', amap: porto })
    expect(whatToShow(rita, '/kpis', '?amap=elsewhere', 'braga').amap).toEqual(braga)
  })
})

describe('T7 AC12, AC13 to AC17: the farm screens', () => {
  const farm = (permissions: Me['farms'][number]['permissions']) =>
    person({ farms: [{ producer: { id: 'bio', name: 'BioGoods' }, roles: ['Papel'], permissions }] })

  it("a farm's person with MEMBERS opens the farm's AMAPs and its people and roles", () => {
    const sofia = farm(['CATALOGUE', 'OFFER', 'DELIVERIES', 'MEMBERS'])
    expect(whatToShow(sofia, '/farm-amaps', '', null).screen).toBe('farmAmaps')
    expect(whatToShow(sofia, '/farm-people', '', null).screen).toBe('farmPeople')
  })

  it('without MEMBERS those addresses open the person’s first screen', () => {
    const tiago = farm(['DELIVERIES'])
    expect(whatToShow(tiago, '/farm-people', '', null).screen).toBe('home')
    expect(whatToShow(tiago, '/farm-amaps', '', null).screen).toBe('home')
  })
})

describe('T8 AC4: every signed-in person opens their notifications', () => {
  it('/notifications for anyone, also without an AMAP; never the first screen', () => {
    expect(whatToShow(person({}), '/notifications', '', null).screen).toBe('notifications')
    expect(whatToShow(person({ managedAmaps: [porto] }), '/notifications', '', null).screen).toBe('notifications')
    expect(whatToShow(person({ coProducerOf: [porto] }), '/', '', null).screen).toBe('home')
  })
})

describe('home and catalogue addresses', () => {
  it('"/" is the home screen and the catalogue has its own address', () => {
    const sofia = person({ farms: [{ producer: { id: 'bio', name: 'BioGoods' }, roles: ['Papel'], permissions: ['CATALOGUE'] }] })
    expect(whatToShow(sofia, '/', '', null).screen).toBe('home')
    expect(whatToShow(sofia, '/catalogue', '', null).screen).toBe('catalogue')
  })
})

describe('T7 review: a co-producer who left the AMAP', () => {
  it('still reaches their subscriptions, and nothing else of that AMAP', () => {
    const shown = whatToShow(person({ formerCoProducerOf: [porto] }), '/coproducer/mine', '', null)
    expect(shown.screen).toBe('coproducer')
    expect(shown.amap).toEqual(porto)
    expect(whatToShow(person({ formerCoProducerOf: [porto] }), '/members', '', null).screen).not.toBe('members')
  })

  it('has "my subscriptions" in the menu but not "subscribe"', () => {
    const left = person({ formerCoProducerOf: [porto] })
    expect(canOpenPath(left, '/coproducer/mine')).toBe(true)
    expect(canOpenPath(left, '/coproducer')).toBe(false)
    expect(canOpenPath(person({ coProducerOf: [porto] }), '/coproducer')).toBe(true)
  })
})
