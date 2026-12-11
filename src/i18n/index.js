import en from './en.js'
import kk from './kk.js'
import ru from './ru.js'

export const SUPPORTED_LOCALES = ['kk', 'ru', 'en']
export const DEFAULT_LOCALE = 'kk'

export const LOCALE_DICTIONARIES = { kk, ru, en }

let activeLocale = DEFAULT_LOCALE

export function normalizeLocale(value) {
  return SUPPORTED_LOCALES.includes(value) ? value : DEFAULT_LOCALE
}

export function getActiveLocale() {
  return activeLocale
}

export function setActiveLocale(nextLocale) {
  activeLocale = normalizeLocale(nextLocale)
  return activeLocale
}

function lookup(dict, key) {
  return key
    .split('.')
    .reduce((node, part) => (node && typeof node === 'object' ? node[part] : undefined), dict)
}

/**
 * Look up a UI string by dot-separated key and fill {placeholders}.
 * Falls back to English, then to the key itself so missing strings never crash.
 */
export function t(key, vars, localeOverride) {
  const loc = localeOverride ? normalizeLocale(localeOverride) : activeLocale
  const value = lookup(LOCALE_DICTIONARIES[loc], key) ?? lookup(en, key)

  if (typeof value !== 'string') return key
  if (!vars) return value

  return value.replace(/\{(\w+)\}/g, (match, name) => (name in vars ? String(vars[name]) : match))
}
