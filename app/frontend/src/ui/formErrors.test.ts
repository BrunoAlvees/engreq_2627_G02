import { describe, expect, it } from 'vitest'
import { fieldMessage } from './formErrors.ts'

const field = (over: Partial<{ valueMissing: boolean; typeMismatch: boolean; tooShort: boolean }>, type = 'text') =>
  ({ type, minLength: 8, validity: { valueMissing: false, typeMismatch: false, tooShort: false, ...over } })

describe('messages under an invalid field', () => {
  it('says what is wrong, in the language of the interface', () => {
    expect(fieldMessage(field({ valueMissing: true }), 'pt-PT')).toBe('Preencha este campo.')
    expect(fieldMessage(field({ typeMismatch: true }, 'email'), 'en')).toContain('valid email')
    expect(fieldMessage(field({ tooShort: true }, 'password'), 'pt-PT')).toBe('Escreva pelo menos 8 caracteres.')
    expect(fieldMessage(field({}), 'en')).toBe('Check this field.')
  })
})
