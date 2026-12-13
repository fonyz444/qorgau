import { adminClient } from './supabase.js'

export class AuthError extends Error {
  constructor(code, message = code, status = 401) {
    super(message)
    this.name = 'AuthError'
    this.code = code
    this.status = status
  }
}

/**
 * Extracts and verifies a Supabase Bearer JWT using local JWKS verification (getClaims).
 * Also rejects blocked accounts and sessions revoked via profiles.session_revoked_after.
 * Returns { id, email, token, claims } or throws AuthError.
 */
export async function requireUser(request, { client } = {}) {
  const header = request.headers.get('authorization') || ''
  const match = header.match(/^Bearer\s+(.+)$/i)
  const token = match?.[1]?.trim()

  if (!token) {
    throw new AuthError('missing_token', 'Authorization Bearer token is required', 401)
  }

  const supabase = client ?? adminClient()
  const { data, error } = await supabase.auth.getClaims(token)

  if (error || !data?.claims?.sub) {
    throw new AuthError('invalid_token', 'Invalid or expired access token', 401)
  }

  const userId = data.claims.sub

  // Enforce user blocking and immediate session revocation across all authenticated APIs.
  if (typeof supabase.from === 'function') {
    const { data: profile, error: profileErr } = await supabase
      .from('profiles')
      .select('blocked_at, session_revoked_after')
      .eq('id', userId)
      .maybeSingle()

    if (profileErr) {
      console.error('[api/auth] failed to verify profile status:', profileErr)
      throw profileErr
    }

    if (profile?.blocked_at) {
      throw new AuthError('account_blocked', 'Your account has been suspended', 403)
    }

    if (profile?.session_revoked_after && typeof data.claims.iat === 'number') {
      const revokedAtSec = Math.floor(Date.parse(profile.session_revoked_after) / 1000)
      if (Number.isFinite(revokedAtSec) && data.claims.iat < revokedAtSec) {
        throw new AuthError('session_revoked', 'Session has been revoked. Please sign in again.', 401)
      }
    }
  }

  return {
    id: userId,
    email: typeof data.claims.email === 'string' ? data.claims.email : null,
    token,
    claims: data.claims,
  }
}
