import { describe, expect, it } from 'vitest'
import { GET as adminGet, resolveAdminRoute } from '../../admin.js'
import { ADMIN_ROLES, evaluateAdminPolicy, requireRole } from './auth.js'

const NOW_MS = Date.parse('2026-12-14T12:00:00.000Z')
const NOW_SEC = Math.floor(NOW_MS / 1000)

function makeUser({
  id = '11111111-1111-4111-8111-111111111111',
  email = 'admin@qorgau.kz',
  aal = 'aal1',
  amr = [{ method: 'oauth', provider: 'google', timestamp: NOW_SEC - 60 }],
  appMetadata = { provider: 'google', providers: ['google'] },
} = {}) {
  return {
    id,
    email,
    token: 'mock-jwt',
    claims: {
      sub: id,
      email,
      aal,
      amr,
      iat: NOW_SEC - 60,
      app_metadata: appMetadata,
    },
  }
}

function mockDbClient({ claims = null, profile = { blocked_at: null, session_revoked_after: null }, dbRole = null } = {}) {
  return {
    auth: {
      async getClaims() {
        return claims ? { data: { claims }, error: null } : { data: null, error: new Error('invalid token') }
      },
    },
    from() {
      return {
        select() {
          return this
        },
        eq() {
          return this
        },
        async maybeSingle() {
          return { data: profile, error: null }
        },
      }
    },
    async rpc(fnName) {
      if (fnName === 'admin_role_of') {
        return { data: dbRole, error: null }
      }
      return { data: null, error: null }
    },
  }
}

const BASE_ENV = {
  ADMIN_EMAILS: 'super@qorgau.kz, admin@qorgau.kz, mod@qorgau.kz, regular@qorgau.kz',
  REQUIRE_MFA: 'false',
  ADMIN_SESSION_TTL_MINUTES: '45',
  ADMIN_REAUTH_MAX_AGE_MINUTES: '5',
}

describe('Admin RBAC authorization matrix (anon, user, moderator, admin, super_admin)', () => {
  it('rejects anon (missing or invalid Bearer token) with 401', async () => {
    const req = new Request('https://qorgau.local/api/admin/me')
    await expect(
      requireRole(req, ADMIN_ROLES, { client: mockDbClient(), env: BASE_ENV, nowMs: NOW_MS }),
    ).rejects.toMatchObject({ status: 401, code: 'missing_token' })

    const badReq = new Request('https://qorgau.local/api/admin/me', {
      headers: { Authorization: 'Bearer bad-token' },
    })
    await expect(
      requireRole(badReq, ADMIN_ROLES, { client: mockDbClient({ claims: null }), env: BASE_ENV, nowMs: NOW_MS }),
    ).rejects.toMatchObject({ status: 401, code: 'invalid_token' })
  })

  it('rejects regular user (no admin_roles row) even if email is in ADMIN_EMAILS', async () => {
    const user = makeUser({ email: 'regular@qorgau.kz' })
    const req = new Request('https://qorgau.local/api/admin/me', {
      headers: { Authorization: 'Bearer valid-jwt' },
    })
    await expect(
      requireRole(req, ADMIN_ROLES, {
        client: mockDbClient({ claims: user.claims, dbRole: null }),
        env: BASE_ENV,
        nowMs: NOW_MS,
      }),
    ).rejects.toMatchObject({ status: 403, code: 'admin_role_required' })
  })

  it('rejects admin_roles user whose email is NOT in ADMIN_EMAILS (or when ADMIN_EMAILS is empty)', () => {
    const outsider = makeUser({ email: 'outsider@qorgau.kz' })
    expect(() =>
      evaluateAdminPolicy({ user: outsider, dbRole: 'super_admin', allowedRoles: ADMIN_ROLES, env: BASE_ENV, nowMs: NOW_MS }),
    ).toThrow(/allowlisted/i)

    const validEmail = makeUser({ email: 'super@qorgau.kz' })
    expect(() =>
      evaluateAdminPolicy({
        user: validEmail,
        dbRole: 'super_admin',
        allowedRoles: ADMIN_ROLES,
        env: { ...BASE_ENV, ADMIN_EMAILS: '' },
        nowMs: NOW_MS,
      }),
    ).toThrow(/allowlisted/i)
  })

  it('enforces moderator vs admin vs super_admin scope boundaries', () => {
    const mod = makeUser({ email: 'mod@qorgau.kz' })
    const adm = makeUser({ email: 'admin@qorgau.kz' })
    const sup = makeUser({ email: 'super@qorgau.kz' })

    // Moderator: allowed on stats & content edit; forbidden on users/logs/delete and roles.
    expect(
      evaluateAdminPolicy({ user: mod, dbRole: 'moderator', allowedRoles: ADMIN_ROLES, env: BASE_ENV, nowMs: NOW_MS }).role,
    ).toBe('moderator')
    expect(() =>
      evaluateAdminPolicy({
        user: mod,
        dbRole: 'moderator',
        allowedRoles: ['super_admin', 'admin'],
        env: BASE_ENV,
        nowMs: NOW_MS,
      }),
    ).toThrow(/not permitted/i)
    expect(() =>
      evaluateAdminPolicy({
        user: mod,
        dbRole: 'moderator',
        allowedRoles: ['super_admin'],
        env: BASE_ENV,
        nowMs: NOW_MS,
      }),
    ).toThrow(/not permitted/i)

    // Admin: allowed on users/logs/delete; forbidden on super_admin roles endpoints.
    expect(
      evaluateAdminPolicy({
        user: adm,
        dbRole: 'admin',
        allowedRoles: ['super_admin', 'admin'],
        env: BASE_ENV,
        nowMs: NOW_MS,
      }).role,
    ).toBe('admin')
    expect(() =>
      evaluateAdminPolicy({
        user: adm,
        dbRole: 'admin',
        allowedRoles: ['super_admin'],
        env: BASE_ENV,
        nowMs: NOW_MS,
      }),
    ).toThrow(/not permitted/i)

    // Super admin: allowed on all scopes including roles.
    expect(
      evaluateAdminPolicy({
        user: sup,
        dbRole: 'super_admin',
        allowedRoles: ['super_admin'],
        env: BASE_ENV,
        nowMs: NOW_MS,
      }).role,
    ).toBe('super_admin')
  })

  it('denies by default when allowedRoles is empty or omitted', () => {
    const sup = makeUser({ email: 'super@qorgau.kz' })
    expect(() =>
      evaluateAdminPolicy({ user: sup, dbRole: 'super_admin', allowedRoles: [], env: BASE_ENV, nowMs: NOW_MS }),
    ).toThrow(/denied/i)
  })
})

describe('REQUIRE_MFA (aal1 vs aal2) toggle', () => {
  it('allows aal1 when REQUIRE_MFA=false (default)', () => {
    const adm = makeUser({ email: 'admin@qorgau.kz', aal: 'aal1' })
    const res = evaluateAdminPolicy({
      user: adm,
      dbRole: 'admin',
      allowedRoles: ADMIN_ROLES,
      env: { ...BASE_ENV, REQUIRE_MFA: 'false' },
      nowMs: NOW_MS,
    })
    expect(res.aal).toBe('aal1')
    expect(res.requireMfa).toBe(false)
  })

  it('rejects aal1 with 403 mfa_required when REQUIRE_MFA=true', () => {
    const adm = makeUser({ email: 'admin@qorgau.kz', aal: 'aal1' })
    let caught
    try {
      evaluateAdminPolicy({
        user: adm,
        dbRole: 'admin',
        allowedRoles: ADMIN_ROLES,
        env: { ...BASE_ENV, REQUIRE_MFA: 'true' },
        nowMs: NOW_MS,
      })
    } catch (err) {
      caught = err
    }
    expect(caught).toMatchObject({ status: 403, code: 'mfa_required' })
  })

  it('allows aal2 when REQUIRE_MFA=true (ignoring totp factor when inspecting primary amr)', () => {
    const adm = makeUser({
      email: 'admin@qorgau.kz',
      aal: 'aal2',
      amr: [
        { method: 'oauth', provider: 'google', timestamp: NOW_SEC - 120 },
        { method: 'totp', timestamp: NOW_SEC - 30 },
      ],
    })
    const res = evaluateAdminPolicy({
      user: adm,
      dbRole: 'admin',
      allowedRoles: ADMIN_ROLES,
      env: { ...BASE_ENV, REQUIRE_MFA: 'true' },
      nowMs: NOW_MS,
    })
    expect(res.aal).toBe('aal2')
    expect(res.requireMfa).toBe(true)
  })
})

describe('Compensating controls: latest amr Google OAuth, short TTL, re-auth, and route whitelist', () => {
  it('rejects email OTP login even when Google is linked in app_metadata.providers', () => {
    const otpUser = makeUser({
      email: 'super@qorgau.kz',
      amr: [
        { method: 'oauth', provider: 'google', timestamp: NOW_SEC - 300 },
        { method: 'otp', timestamp: NOW_SEC - 20 }, // latest sign-in was email OTP!
      ],
      appMetadata: { provider: 'google', providers: ['email', 'google'] },
    })
    let caught
    try {
      evaluateAdminPolicy({ user: otpUser, dbRole: 'super_admin', allowedRoles: ADMIN_ROLES, env: BASE_ENV, nowMs: NOW_MS })
    } catch (err) {
      caught = err
    }
    expect(caught).toMatchObject({ status: 403, code: 'google_oauth_required' })
  })

  it('rejects non-Google OAuth providers', () => {
    const ghUser = makeUser({
      email: 'super@qorgau.kz',
      amr: [{ method: 'oauth', provider: 'github', timestamp: NOW_SEC - 20 }],
      appMetadata: { provider: 'github', providers: ['github'] },
    })
    let caught
    try {
      evaluateAdminPolicy({ user: ghUser, dbRole: 'super_admin', allowedRoles: ADMIN_ROLES, env: BASE_ENV, nowMs: NOW_MS })
    } catch (err) {
      caught = err
    }
    expect(caught).toMatchObject({ status: 403, code: 'google_oauth_required' })
  })

  it('enforces short TTL (45 min) and fresh re-auth (5 min) on dangerous actions', () => {
    const expired = makeUser({
      email: 'super@qorgau.kz',
      amr: [{ method: 'oauth', provider: 'google', timestamp: NOW_SEC - 46 * 60 }],
    })
    let ttlErr
    try {
      evaluateAdminPolicy({ user: expired, dbRole: 'super_admin', allowedRoles: ADMIN_ROLES, env: BASE_ENV, nowMs: NOW_MS })
    } catch (err) {
      ttlErr = err
    }
    expect(ttlErr).toMatchObject({ status: 401, code: 'admin_session_expired' })

    const staleReauth = makeUser({
      email: 'super@qorgau.kz',
      amr: [{ method: 'oauth', provider: 'google', timestamp: NOW_SEC - 10 * 60 }],
    })
    // Normal read succeeds at 10 min...
    expect(
      evaluateAdminPolicy({
        user: staleReauth,
        dbRole: 'super_admin',
        allowedRoles: ADMIN_ROLES,
        requireReauth: false,
        env: BASE_ENV,
        nowMs: NOW_MS,
      }).role,
    ).toBe('super_admin')

    // ...but dangerous action with requireReauth=true fails with 403 reauth_required!
    let reauthErr
    try {
      evaluateAdminPolicy({
        user: staleReauth,
        dbRole: 'super_admin',
        allowedRoles: ADMIN_ROLES,
        requireReauth: true,
        env: BASE_ENV,
        nowMs: NOW_MS,
      })
    } catch (err) {
      reauthErr = err
    }
    expect(reauthErr).toMatchObject({ status: 403, code: 'reauth_required' })
  })

  it('rejects unknown and traversal routes in api/admin.js whitelist with 404', async () => {
    expect(resolveAdminRoute(new Request('https://q.local/api/admin?__route=stats/export'))).not.toBeNull()
    expect(resolveAdminRoute(new Request('https://q.local/api/admin?__route=unknown-debug'))).toBeNull()
    expect(resolveAdminRoute(new Request('https://q.local/api/admin?__route=../profile'))).toBeNull()

    const res = await adminGet(new Request('https://q.local/api/admin?__route=secret'))
    expect(res.status).toBe(404)
  })
})

describe('Email + Password + TOTP 2FA (AAL2) admin authentication', () => {
  it('ALWAYS rejects password-only login (aal1) with 403 mfa_required even when REQUIRE_MFA=false', () => {
    const pwdAal1 = makeUser({
      email: 'super@qorgau.kz',
      aal: 'aal1',
      amr: [{ method: 'password', timestamp: NOW_SEC - 30 }],
      appMetadata: { provider: 'email', providers: ['email'] },
    })
    let caught
    try {
      evaluateAdminPolicy({
        user: pwdAal1,
        dbRole: 'super_admin',
        allowedRoles: ADMIN_ROLES,
        env: { ...BASE_ENV, REQUIRE_MFA: 'false' },
        nowMs: NOW_MS,
      })
    } catch (err) {
      caught = err
    }
    expect(caught).toMatchObject({ status: 403, code: 'mfa_required' })
  })

  it('rejects password + aal2 when no MFA factor entry exists in amr', () => {
    const forgedAal2 = makeUser({
      email: 'super@qorgau.kz',
      aal: 'aal2',
      amr: [{ method: 'password', timestamp: NOW_SEC - 30 }],
      appMetadata: { provider: 'email', providers: ['email'] },
    })
    let caught
    try {
      evaluateAdminPolicy({
        user: forgedAal2,
        dbRole: 'super_admin',
        allowedRoles: ADMIN_ROLES,
        env: { ...BASE_ENV, REQUIRE_MFA: 'true' },
        nowMs: NOW_MS,
      })
    } catch (err) {
      caught = err
    }
    expect(caught).toMatchObject({ status: 403, code: 'mfa_required' })
  })

  it('allows password + verified TOTP (aal2) under both REQUIRE_MFA=false and REQUIRE_MFA=true', () => {
    const pwdTotp = makeUser({
      email: 'super@qorgau.kz',
      aal: 'aal2',
      amr: [
        { method: 'password', timestamp: NOW_SEC - 120 },
        { method: 'totp', timestamp: NOW_SEC - 20 },
      ],
      appMetadata: { provider: 'email', providers: ['email'] },
    })

    for (const flag of ['false', 'true']) {
      const res = evaluateAdminPolicy({
        user: pwdTotp,
        dbRole: 'super_admin',
        allowedRoles: ADMIN_ROLES,
        env: { ...BASE_ENV, REQUIRE_MFA: flag },
        nowMs: NOW_MS,
      })
      expect(res.role).toBe('super_admin')
      expect(res.authMethod).toBe('password')
      expect(res.hasMfa).toBe(true)
      expect(res.aal).toBe('aal2')
    }
  })

  it('allows fresh TOTP step-up to satisfy 5-min re-auth while still enforcing 45-min primary TTL', () => {
    // Primary password login was 15 min ago (within 45-min TTL, past 5-min re-auth),
    // but admin just verified a fresh TOTP code 30 seconds ago!
    const refreshedTotp = makeUser({
      email: 'super@qorgau.kz',
      aal: 'aal2',
      amr: [
        { method: 'password', timestamp: NOW_SEC - 15 * 60 },
        { method: 'mfa/totp', timestamp: NOW_SEC - 30 },
      ],
      appMetadata: { provider: 'email', providers: ['email'] },
    })
    const res = evaluateAdminPolicy({
      user: refreshedTotp,
      dbRole: 'super_admin',
      allowedRoles: ADMIN_ROLES,
      requireReauth: true,
      env: { ...BASE_ENV, REQUIRE_MFA: 'true' },
      nowMs: NOW_MS,
    })
    expect(res.role).toBe('super_admin')

    // However, if primary password login was 50 min ago (> 45-min TTL), even a fresh TOTP cannot extend the session!
    const expiredPrimary = makeUser({
      email: 'super@qorgau.kz',
      aal: 'aal2',
      amr: [
        { method: 'password', timestamp: NOW_SEC - 50 * 60 },
        { method: 'totp', timestamp: NOW_SEC - 10 },
      ],
      appMetadata: { provider: 'email', providers: ['email'] },
    })
    let caught
    try {
      evaluateAdminPolicy({
        user: expiredPrimary,
        dbRole: 'super_admin',
        allowedRoles: ADMIN_ROLES,
        requireReauth: true,
        env: { ...BASE_ENV, REQUIRE_MFA: 'true' },
        nowMs: NOW_MS,
      })
    } catch (err) {
      caught = err
    }
    expect(caught).toMatchObject({ status: 401, code: 'admin_session_expired' })
  })

  it('still rejects email OTP login even when aal2 + totp is present', () => {
    const otpWithTotp = makeUser({
      email: 'super@qorgau.kz',
      aal: 'aal2',
      amr: [
        { method: 'otp', timestamp: NOW_SEC - 60 },
        { method: 'totp', timestamp: NOW_SEC - 20 },
      ],
      appMetadata: { provider: 'email', providers: ['email'] },
    })
    let caught
    try {
      evaluateAdminPolicy({
        user: otpWithTotp,
        dbRole: 'super_admin',
        allowedRoles: ADMIN_ROLES,
        env: { ...BASE_ENV, REQUIRE_MFA: 'true' },
        nowMs: NOW_MS,
      })
    } catch (err) {
      caught = err
    }
    expect(caught).toMatchObject({ status: 403, code: 'google_oauth_required' })
  })
})
