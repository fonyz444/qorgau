import { describe, expect, it } from 'vitest'
import { LOCALE_DICTIONARIES, t } from './index.js'

function flattenKeys(obj, prefix = '') {
  const out = {}
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k
    if (v && typeof v === 'object') {
      Object.assign(out, flattenKeys(v, key))
    } else {
      out[key] = v
    }
  }
  return out
}

function extractPlaceholders(str) {
  return [...String(str).matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort()
}

describe('i18n dictionaries', () => {
  const enFlat = flattenKeys(LOCALE_DICTIONARIES.en)
  const enKeys = Object.keys(enFlat).sort()

  for (const locale of ['kk', 'ru']) {
    it(`${locale} dictionary has exact 1:1 key and placeholder parity with en`, () => {
      const flat = flattenKeys(LOCALE_DICTIONARIES[locale])
      expect(Object.keys(flat).sort()).toEqual(enKeys)

      for (const key of enKeys) {
        expect(typeof flat[key]).toBe('string')
        expect(flat[key].length).toBeGreaterThan(0)
        expect(extractPlaceholders(flat[key])).toEqual(extractPlaceholders(enFlat[key]))
      }
    })
  }

  it('interpolates placeholders and defaults to Kazakh', () => {
    expect(t('progressPage.totalScoreValue', { score: 60, max: 90 }, 'kk')).toBe('60 / 90')
    expect(t('progressPage.totalScoreValue', { score: 60, max: 90 }, 'ru')).toBe('60 / 90')
    expect(t('home.start', undefined, 'kk')).toBe('Оқуды бастау')
  })
})
