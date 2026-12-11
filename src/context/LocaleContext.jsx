import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { DEFAULT_LOCALE, normalizeLocale, setActiveLocale, SUPPORTED_LOCALES, t as translate } from '../i18n/index.js'
import { useAuth } from './AuthContext.jsx'

const LOCALE_STORAGE_KEY = 'qorgau.locale.v1'

function readStoredLocale() {
  try {
    const raw = window.localStorage.getItem(LOCALE_STORAGE_KEY)
    return raw && SUPPORTED_LOCALES.includes(raw) ? raw : null
  } catch {
    return null
  }
}

function writeStoredLocale(locale) {
  try {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, locale)
  } catch {
    // ignore storage errors
  }
}

const LocaleContext = createContext(null)

/**
 * Manages the active interface & scenario language (default: Kazakh 'kk').
 * Syncs with localStorage, <html lang>, document.title, and the user's Supabase profile.
 */
export function LocaleProvider({ children }) {
  const { user, profile, updateProfile } = useAuth()
  const [explicitLocale, setExplicitLocale] = useState(() => readStoredLocale())
  const [userPickedThisSession, setUserPickedThisSession] = useState(false)

  // Priority:
  // 1. If user explicitly switched language in this session -> explicitLocale
  // 2. Else if signed in and profile.locale is loaded -> profile.locale
  // 3. Else stored localStorage locale or default 'kk'
  const locale = normalizeLocale(
    userPickedThisSession
      ? explicitLocale ?? DEFAULT_LOCALE
      : profile?.locale ?? explicitLocale ?? DEFAULT_LOCALE,
  )

  // Synchronously set module-level active locale before rendering children so `t()` stays in sync.
  setActiveLocale(locale)

  useEffect(() => {
    document.documentElement.lang = locale
    document.title = translate('app.pageTitle', undefined, locale)
  }, [locale])

  const setLocale = useCallback(
    (nextRaw, { syncProfile = true } = {}) => {
      const next = normalizeLocale(nextRaw)
      setUserPickedThisSession(true)
      setActiveLocale(next)
      setExplicitLocale(next)
      writeStoredLocale(next)

      if (syncProfile && user && profile?.locale !== next) {
        updateProfile({ locale: next }).catch(() => {})
      }
    },
    [user, profile, updateProfile],
  )

  const boundT = useCallback((key, vars) => translate(key, vars, locale), [locale])

  const value = useMemo(
    () => ({
      locale,
      setLocale,
      supportedLocales: SUPPORTED_LOCALES,
      t: boundT,
    }),
    [locale, setLocale, boundT],
  )

  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>
}

export function useLocale() {
  const ctx = useContext(LocaleContext)
  if (!ctx) throw new Error('useLocale must be used inside LocaleProvider')
  return ctx
}
