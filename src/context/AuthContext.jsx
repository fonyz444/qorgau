import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { apiFetch } from '../lib/api.js'
import { sanitizePostAuthRedirect } from '../lib/authRedirect.js'
import { isAuthConfigured, supabase } from '../lib/supabaseClient.js'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null)
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(isAuthConfigured)

  const loadProfile = useCallback(async (accessToken) => {
    if (!accessToken) {
      setProfile(null)
      return null
    }
    try {
      const data = await apiFetch('/api/profile', { token: accessToken })
      setProfile(data?.profile ?? null)
      return data?.profile ?? null
    } catch {
      return null
    }
  }, [])

  useEffect(() => {
    if (!supabase) return undefined

    let active = true

    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!active) return
        const nextSession = data?.session ?? null
        setSession(nextSession)
        if (nextSession?.access_token) {
          loadProfile(nextSession.access_token)
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!active) return
      setSession(nextSession ?? null)
      setLoading(false)
      if (nextSession?.access_token) {
        loadProfile(nextSession.access_token)
      } else {
        setProfile(null)
      }
    })

    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [loadProfile])

  const sendEmailCode = useCallback(async (email) => {
    if (!supabase) throw new Error('Authentication is not configured')
    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: {
        emailRedirectTo: `${window.location.origin}/auth/callback`,
      },
    })
    if (error) throw error
  }, [])

  const verifyEmailCode = useCallback(async (email, code) => {
    if (!supabase) throw new Error('Authentication is not configured')
    const { data, error } = await supabase.auth.verifyOtp({
      email: email.trim(),
      token: code.trim(),
      type: 'email',
    })
    if (error) throw error
    return data
  }, [])

  const signInWithPassword = useCallback(async (email, password) => {
    if (!supabase) throw new Error('Authentication is not configured')
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    })
    if (error) throw error
    if (data?.session) {
      setSession(data.session)
    }
    return data
  }, [])

  const signUpWithPassword = useCallback(async ({ email, password, displayName = '' }) => {
    if (!supabase) throw new Error('Authentication is not configured')
    const cleanName = displayName.trim()
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        emailRedirectTo: `${window.location.origin}/auth/callback`,
        ...(cleanName ? { data: { full_name: cleanName } } : {}),
      },
    })
    if (error) throw error
    if (data?.session) {
      setSession(data.session)
    }
    return data
  }, [])

  const updatePassword = useCallback(async (newPassword) => {
    if (!supabase) throw new Error('Authentication is not configured')
    const { data, error } = await supabase.auth.updateUser({ password: newPassword })
    if (error) throw error
    return data
  }, [])

  const listMfaFactors = useCallback(async () => {
    if (!supabase) throw new Error('Authentication is not configured')
    const { data, error } = await supabase.auth.mfa.listFactors()
    if (error) throw error
    return data
  }, [])

  const enrollTotp = useCallback(async (friendlyName = 'QORGAU Admin') => {
    if (!supabase) throw new Error('Authentication is not configured')
    const { data: existing } = await supabase.auth.mfa.listFactors()
    const staleUnverified = (existing?.all ?? []).filter(
      (f) => f.factor_type === 'totp' && f.status === 'unverified',
    )
    for (const stale of staleUnverified) {
      try {
        await supabase.auth.mfa.unenroll({ factorId: stale.id })
      } catch {
        // ignore stale unverified factor cleanup error
      }
    }
    const { data, error } = await supabase.auth.mfa.enroll({
      factorType: 'totp',
      issuer: 'QORGAU Admin',
      friendlyName,
    })
    if (error) throw error
    return data
  }, [])

  const verifyTotp = useCallback(async ({ factorId, code }) => {
    if (!supabase) throw new Error('Authentication is not configured')
    const cleanCode = String(code ?? '').replace(/\s+/g, '')
    const { data, error } = await supabase.auth.mfa.challengeAndVerify({
      factorId,
      code: cleanCode,
    })
    if (error) throw error
    const { data: refreshed } = await supabase.auth.getSession()
    if (refreshed?.session) {
      setSession(refreshed.session)
    }
    return data
  }, [])

  const unenrollMfaFactor = useCallback(async (factorId) => {
    if (!supabase) throw new Error('Authentication is not configured')
    const { data, error } = await supabase.auth.mfa.unenroll({ factorId })
    if (error) throw error
    return data
  }, [])

  const signInWithGoogle = useCallback(async ({ nextPath = null, forceLogin = false } = {}) => {
    if (!supabase) throw new Error('Authentication is not configured')
    if (nextPath) {
      const safeNext = sanitizePostAuthRedirect(nextPath)
      if (safeNext.startsWith('/admin')) {
        try {
          window.sessionStorage.setItem('qorgau.auth.next', safeNext)
        } catch {
          // ignore storage errors
        }
      }
    }
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}/auth/callback`,
        ...(forceLogin ? { queryParams: { prompt: 'login' } } : {}),
      },
    })
    if (error) throw error
  }, [])

  const reauthWithGoogle = useCallback(
    async (nextPath = '/admin') => signInWithGoogle({ nextPath, forceLogin: true }),
    [signInWithGoogle],
  )

  const updateProfile = useCallback(async (updates) => {
    const data = await apiFetch('/api/profile', {
      method: 'PATCH',
      body: updates,
    })
    if (data?.profile) {
      setProfile(data.profile)
    }
    return data?.profile ?? null
  }, [])

  const signOut = useCallback(async () => {
    if (!supabase) return
    await supabase.auth.signOut({ scope: 'global' })
    setSession(null)
    setProfile(null)
  }, [])

  const value = useMemo(
    () => ({
      session,
      user: session?.user ?? null,
      profile,
      loading,
      isAuthConfigured,
      sendEmailCode,
      verifyEmailCode,
      signInWithPassword,
      signUpWithPassword,
      updatePassword,
      listMfaFactors,
      enrollTotp,
      verifyTotp,
      unenrollMfaFactor,
      signInWithGoogle,
      reauthWithGoogle,
      updateProfile,
      signOut,
    }),
    [
      session,
      profile,
      loading,
      sendEmailCode,
      verifyEmailCode,
      signInWithPassword,
      signUpWithPassword,
      updatePassword,
      listMfaFactors,
      enrollTotp,
      verifyTotp,
      unenrollMfaFactor,
      signInWithGoogle,
      reauthWithGoogle,
      updateProfile,
      signOut,
    ],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
