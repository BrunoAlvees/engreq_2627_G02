import { describe, expect, it } from 'vitest'
import { countKey } from './counts.ts'
import { messages } from './messages.ts'

describe('counts on the FAIR administration screen', () => {
  it('uses the singular only for one', () => {
    expect(countKey('periodsCount', 1)).toBe('periodsCountOne')
    expect(countKey('periodsCount', 0)).toBe('periodsCount')
    expect(countKey('periodsCount', 2)).toBe('periodsCount')
  })
  it('has the singular texts in both languages', () => {
    expect([messages.pt.periodsCountOne, messages.pt.activeFarmsOne]).toEqual(['1 período', '1 quinta ativa'])
    expect([messages.en.periodsCountOne, messages.en.activeFarmsOne]).toEqual(['1 period', '1 active farm'])
  })
})
