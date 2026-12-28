import { describe, expect, it } from 'vitest'
import { linkOf, sentAt, shellRole } from './format.ts'

const none = { managedAmaps: [], farms: [], coProducerOf: [], fairAdministrator: false }

describe('T8 AC4: the list of notifications', () => {
  it('shows when each one was sent in Portugal time, dd/mm/yyyy (23:30 UTC in summer is the next day)', () => {
    expect(sentAt('2027-07-01T23:30:00.000Z', 'pt')).toBe('02/07/2027, 00:30')
    expect(sentAt('2027-01-12T09:05:00.000Z', 'en')).toBe('12/01/2027, 09:05')
  })

  it('opens with the menu of the person main role', () => {
    expect(shellRole({ ...none, managedAmaps: [{}], coProducerOf: [{}] })).toBe('manager')
    expect(shellRole({ ...none, farms: [{}] })).toBe('producer')
    expect(shellRole({ ...none, coProducerOf: [{}] })).toBe('coproducer')
    expect(shellRole({ ...none, fairAdministrator: true })).toBe('admin')
    expect(shellRole(none)).toBe('coproducer')
  })
})

describe('the link of a notification', () => {
  it('reads the screen from the email text, keeping only the path inside the app', () => {
    expect(linkOf('Olá,\n\nAbrir na plataforma: https://fairamap.test/members?amap=porto')).toBe('/members?amap=porto')
    expect(linkOf('Abrir na plataforma: https://elsewhere.example//evil.example/x')).toBe('/evil.example/x')
  })

  it('gives nothing for an email without that line', () => {
    expect(linkOf('Olá,\n\nPode ver os detalhes na plataforma FAIR-AMAP.')).toBeUndefined()
  })
})
