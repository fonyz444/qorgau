import { requireUser } from '../auth.js'
import { HttpError } from '../http.js'
import { adminClient } from '../supabase.js'

export const ADMIN_ROLES = Object.freeze(['super_admin', 'admin', 'moderator'])

const MFA_AMR_METHODS = new Set([
  'totp',
  'mfa/totp',
  'webauthn',
  'mfa/webauthn',
  'recovery',
  'mfa/recovery_code',
  'mfa/phone',
])

function clampInt(raw, min, max, fallback) {
  const parsed = Number.parseInt(String(raw ?? ''), 10)
  if (!Number.isFinite(parsed)) return fallback
  return Math.max(min, Math.min(max, parsed))
}

/** Parses server-only ADMIN_EMAILS allowlist into a lowercased Set. Empty = deny all. */
export function parseAdminEmails(raw) {
  if (typeof raw !== 'string' || !raw.trim()) return new Set()
  return new Set(
    raw
      .split(/[,;\s]+/)
      .map((item) => item.trim().toLowerCase())
      .filter(Boolean),
  )
}

/**
 * Finds the most recent PRIMARY sign-in entry in JWT `amr` (excluding MFA step-up factors).
 * Checks authentication by the latest login method in `amr`, never by linked identity lists.
 */
export function getLatestPrimaryAmr(claims) {
  const amr = Array.isArray(claims?.amr) ? claims.amr : []
  let latest = null

  for (const entry of amr) {
    if (!entry || typeof entry !== 'object') continue
    const method = typeof entry.method === 'string' ? entry.method.toLowerCase().trim() : ''
    if (!method || MFA_AMR_METHODS.has(method)) continue

    const ts = typeof entry.timestamp === 'number' && Number.isFinite(entry.timestamp) ? entry.timestamp : null
    if (ts === null) continue

    if (!latest || ts > latest.timestamp) {
      latest = {
        method,
        timestamp: ts,
        provider: typeof entry.provider === 'string' ? entry.provider.toLowerCase().trim() : null,
      }
    }
  }

  return latest
}

/**
 * Finds the most recent MFA step-up entry (e.g. `totp`, `mfa/totp`, `mfa/webauthn`) in JWT `amr`.
 */
export function getLatestMfaAmr(claims) {
  const amr = Array.isArray(claims?.amr) ? claims.amr : []
  let latest = null

  for (const entry of amr) {
    if (!entry || typeof entry !== 'object') continue
    const method = typeof entry.method === 'string' ? entry.method.toLowerCase().trim() : ''
    if (!method || !MFA_AMR_METHODS.has(method)) continue

    const ts = typeof entry.timestamp === 'number' && Number.isFinite(entry.timestamp) ? entry.timestamp : null
    if (ts === null) continue

    if (!latest || ts > latest.timestamp) {
      latest = { method, timestamp: ts }
    }
  }

  return latest
}

/**
 * Pure policy evaluation for admin access (deny by default).
 * Designed for direct Vitest verification across all role/MFA/AMR/TTL combinations.
 */
export function evaluateAdminPolicy({
  user,
  dbRole,
  allowedRoles,
  requireReauth = false,
  env = process.env,
  nowMs = Date.now(),
}) {
  // 1. Deny by default if caller forgot to specify allowedRoles.
  if (!Array.isArray(allowedRoles) || allowedRoles.length === 0) {
    throw new HttpError(403, 'forbidden', 'Access denied')
  }

  // 2. Allowlist check (ADMIN_EMAILS is mandatory; empty = deny all).
  const allowlist = parseAdminEmails(env.ADMIN_EMAILS)
  const email = typeof user?.email === 'string' ? user.email.trim().toLowerCase() : ''
  if (!email || allowlist.size === 0 || !allowlist.has(email)) {
    throw new HttpError(403, 'admin_access_denied', 'Admin access is restricted to allowlisted accounts')
  }

  // 3. DB role check (allowlist alone is NEVER enough; role must exist in admin_roles).
  if (!dbRole || !ADMIN_ROLES.includes(dbRole)) {
    throw new HttpError(403, 'admin_role_required', 'No active admin role assigned')
  }
  if (!allowedRoles.includes(dbRole)) {
    throw new HttpError(403, 'forbidden_role', `Role "${dbRole}" is not permitted for this action`)
  }

  const claims = user?.claims ?? {}

  // 4. Primary authentication method check (strictly by latest primary `amr`, never linked identities):
  //    - `oauth` (Google only): allowed with aal1 when REQUIRE_MFA=false, or aal2 when REQUIRE_MFA=true.
  //    - `password`: ALWAYS requires verified MFA (`aal2` + MFA factor in `amr`), even if REQUIRE_MFA=false.
  //    - `otp` / `magiclink` / non-Google OAuth: always rejected.
  const latestPrimaryAmr = getLatestPrimaryAmr(claims)
  const latestMfaAmr = getLatestMfaAmr(claims)
  const aal = typeof claims.aal === 'string' ? claims.aal.toLowerCase().trim() : 'aal1'
  const requireMfa = String(env.REQUIRE_MFA ?? 'false').toLowerCase() === 'true'

  if (!latestPrimaryAmr || (latestPrimaryAmr.method !== 'oauth' && latestPrimaryAmr.method !== 'password')) {
    throw new HttpError(
      403,
      'google_oauth_required',
      'Admin access requires Password + 2FA (TOTP) or Google OAuth',
    )
  }

  if (latestPrimaryAmr.method === 'oauth') {
    // If GoTrue includes `provider` directly on the latest `amr` entry, require it to be `google`.
    // Otherwise (standard Supabase JWT `{ method: "oauth", timestamp }`), verify the OAuth provider
    // is strictly `google` (no other OAuth providers such as github/apple).
    if (latestPrimaryAmr.provider) {
      if (latestPrimaryAmr.provider !== 'google') {
        throw new HttpError(
          403,
          'google_oauth_required',
          'Admin access requires Password + 2FA (TOTP) or Google OAuth',
        )
      }
    } else {
      const claimProvider =
        typeof claims?.app_metadata?.provider === 'string'
          ? claims.app_metadata.provider.toLowerCase().trim()
          : null
      const rawProviders = Array.isArray(claims?.app_metadata?.providers)
        ? claims.app_metadata.providers.map((p) => String(p).toLowerCase().trim())
        : claimProvider
          ? [claimProvider]
          : []
      const oauthProviders = rawProviders.filter((p) => p !== 'email' && p !== 'phone')
      if (oauthProviders.length !== 1 || oauthProviders[0] !== 'google') {
        throw new HttpError(
          403,
          'google_oauth_required',
          'Admin access requires Password + 2FA (TOTP) or Google OAuth',
        )
      }
    }
  }

  // 5. MFA check:
  //    - Password logins ALWAYS require aal2 + an MFA entry in `amr` (no password-only bypass).
  //    - When REQUIRE_MFA=true, Google OAuth logins also require aal2.
  const isPasswordLogin = latestPrimaryAmr.method === 'password'
  const hasVerifiedMfa = aal === 'aal2' && (!isPasswordLogin || Boolean(latestMfaAmr))
  if ((isPasswordLogin || requireMfa) && !hasVerifiedMfa) {
    throw new HttpError(
      403,
      'mfa_required',
      isPasswordLogin
        ? 'Multi-factor authentication (TOTP / AAL2) is required for password admin login'
        : 'Multi-factor authentication (AAL2) is required to access the admin panel',
    )
  }

  // 6. Short admin session TTL (30–60 minutes, default 45) anchored to primary sign-in timestamp.
  const nowSec = Math.floor(nowMs / 1000)
  const ttlMinutes = clampInt(env.ADMIN_SESSION_TTL_MINUTES, 30, 60, 45)
  const authAgeSec = nowSec - latestPrimaryAmr.timestamp

  if (authAgeSec < -300 || authAgeSec > ttlMinutes * 60) {
    throw new HttpError(
      401,
      'admin_session_expired',
      `Admin session exceeded ${ttlMinutes}-minute limit. Please sign in again.`,
      { ttlMinutes },
    )
  }

  // 7. Re-authentication check for dangerous actions (delete, role change, block/unblock).
  //    A fresh TOTP verification (aal2) satisfies re-auth just like a fresh Google OAuth sign-in.
  const reauthMaxMinutes = clampInt(env.ADMIN_REAUTH_MAX_AGE_MINUTES, 1, 15, 5)
  const latestReauthTs =
    aal === 'aal2' && latestMfaAmr
      ? Math.max(latestPrimaryAmr.timestamp, latestMfaAmr.timestamp)
      : latestPrimaryAmr.timestamp
  const reauthAgeSec = nowSec - latestReauthTs

  if (requireReauth && (reauthAgeSec < -300 || reauthAgeSec > reauthMaxMinutes * 60)) {
    throw new HttpError(
      403,
      'reauth_required',
      `Recent re-authentication (within ${reauthMaxMinutes} min) via 2FA code or Google is required for this action.`,
      { maxAgeMinutes: reauthMaxMinutes },
    )
  }

  return {
    id: user.id,
    email,
    role: dbRole,
    aal,
    authMethod: latestPrimaryAmr.method,
    hasMfa: Boolean(latestMfaAmr),
    authTimestamp: latestPrimaryAmr.timestamp,
    sessionExpiresAt: new Date((latestPrimaryAmr.timestamp + ttlMinutes * 60) * 1000).toISOString(),
    reauthValidUntil: new Date((latestReauthTs + reauthMaxMinutes * 60) * 1000).toISOString(),
    requireMfa,
  }
}

/**
 * Full server guard chain for /api/admin/*:
 * requireUser -> admin_role_of (service_role) -> ADMIN_EMAILS -> latest amr Google OAuth
 * -> REQUIRE_MFA (aal2) -> short session TTL -> optional re-auth.
 */
export async function requireRole(
  request,
  allowedRoles,
  { requireReauth = false, client, env = process.env, nowMs = Date.now() } = {},
) {
  const db = client ?? adminClient()
  const user = await requireUser(request, { client: db })

  const { data: dbRole, error: roleErr } = await db.rpc('admin_role_of', {
    target_user_id: user.id,
  })

  if (roleErr) {
    console.error('[api/admin/auth] admin_role_of failed:', roleErr)
    throw roleErr
  }

  return evaluateAdminPolicy({
    user,
    dbRole: typeof dbRole === 'string' ? dbRole : null,
    allowedRoles,
    requireReauth,
    env,
    nowMs,
  })
}

export const requireAdmin = requireRole

/**
 * Revokes all active Supabase sessions & refresh tokens for a user (role change / block)
 * and marks profiles.session_revoked_after = now() so even unexpired JWTs are rejected immediately.
 */
export async function revokeUserSessions(targetUserId, { client } = {}) {
  const db = client ?? adminClient()
  const { error } = await db.rpc('revoke_user_sessions', {
    target_user_id: targetUserId,
  })
  if (error) {
    console.error('[api/admin/auth] revoke_user_sessions failed:', error)
    throw error
  }
}
