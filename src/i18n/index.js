import en from './en.js'

/**
 * Minimal translation helper.
 * Add new locales to `locales` and switch `currentLocale` when
 * Russian / Kazakh translations become available.
 */
const locales = { en }
const currentLocale = 'en'

/**
 * Look up a UI string by dot-separated key and fill {placeholders}.
 * Falls back to the key itself so a missing string is visible but never crashes.
 *
 * @example t('progressPage.total', { score: 40, max: 90 })
 */
export function t(key, vars) {
  const value = key
    .split('.')
    .reduce((node, part) => (node && typeof node === 'object' ? node[part] : undefined), locales[currentLocale])

  if (typeof value !== 'string') return key
  if (!vars) return value

  return value.replace(/\{(\w+)\}/g, (match, name) => (name in vars ? String(vars[name]) : match))
}
