// Matches 13-19 digits optionally separated by single spaces or hyphens (bank card numbers),
// using negative lookbehind/lookahead so it doesn't slice inside longer numbers.
const CARD_PATTERN = /(?<!\d)(?:\d[ -]?){12,18}\d(?!\d)/g

// Matches standalone 12-digit numbers (Kazakhstan IIN format).
const IIN_PATTERN = /(?<!\d)\d{12}(?!\d)/g

/**
 * Masks potential real bank card numbers (13–19 digits) and 12-digit IINs
 * before user text is sent to an external LLM or persisted to the database.
 */
export function redactPII(input) {
  if (typeof input !== 'string' || input.length === 0) return ''

  // First replace standalone 12-digit IINs, then 13-19 digit card numbers.
  const withoutIin = input.replace(IIN_PATTERN, '[REDACTED-IIN]')

  return withoutIin.replace(CARD_PATTERN, (match) => {
    const digitsOnly = match.replace(/\D/g, '')
    if (digitsOnly.length >= 13 && digitsOnly.length <= 19) {
      return '[REDACTED-CARD]'
    }
    return match
  })
}
