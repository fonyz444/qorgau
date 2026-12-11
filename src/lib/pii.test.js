import { describe, expect, it } from 'vitest'
import { redactPII } from './pii.js'

describe('redactPII', () => {
  it('masks 16-digit bank card numbers with spaces, hyphens, or plain digits', () => {
    expect(redactPII('My Kaspi card is 4400 4301 1234 5678')).toBe('My Kaspi card is [REDACTED-CARD]')
    expect(redactPII('Card: 5169-4971-0000-1111.')).toBe('Card: [REDACTED-CARD].')
    expect(redactPII('4400430199998888')).toBe('[REDACTED-CARD]')
  })

  it('masks standalone 12-digit IINs', () => {
    expect(redactPII('Менің ЖСН 950412300451 екен')).toBe('Менің ЖСН [REDACTED-IIN] екен')
  })

  it('preserves tenge amounts, short OTP codes, and +7 phone numbers', () => {
    const sample = 'Төлем 85 000 ₸ немесе 1 500 000 ₸, код 538204 (1414), тел +7 705 000 81 30'
    expect(redactPII(sample)).toBe(sample)
  })
})
