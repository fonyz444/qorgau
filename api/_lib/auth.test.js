import { describe, expect, it } from 'vitest'
import { ProfileUpdateSchema } from '../../src/lib/schemas.js'
import { BlockUserSchema, StatsFilterQuerySchema } from './admin/schemas.js'
import { AuthError, requireUser } from './auth.js'

function mockSupabaseClient({ claims, profile }) {
  return {
    auth: {
      async getClaims() {
        return claims ? { data: { claims }, error: null } : { data: null, error: new Error('invalid') }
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
  }
}

describe('requireUser session revocation & blocking', () => {
  it('returns 401 session_revoked for an old token issued before block/revocation', async () => {
    const revokedAt = '2026-12-13T15:00:00.000Z'
    const oldIat = Math.floor(Date.parse('2026-12-13T14:55:00.000Z') / 1000)

    const req = new Request('https://qorgau.local/api/profile', {
      headers: { Authorization: 'Bearer old-jwt-token' },
    })

    const client = mockSupabaseClient({
      claims: { sub: 'user-1', email: 'user@example.com', iat: oldIat },
      profile: { blocked_at: revokedAt, session_revoked_after: revokedAt },
    })

    await expect(requireUser(req, { client })).rejects.toMatchObject({
      name: 'AuthError',
      code: 'session_revoked',
      status: 401,
    })
  })

  it('returns 403 account_blocked if account is blocked even without older iat', async () => {
    const blockedAt = '2026-12-13T15:00:00.000Z'
    const newerIat = Math.floor(Date.parse('2026-12-13T15:05:00.000Z') / 1000)

    const req = new Request('https://qorgau.local/api/profile', {
      headers: { Authorization: 'Bearer jwt-token' },
    })

    const client = mockSupabaseClient({
      claims: { sub: 'user-1', email: 'user@example.com', iat: newerIat },
      profile: { blocked_at: blockedAt, session_revoked_after: blockedAt },
    })

    await expect(requireUser(req, { client })).rejects.toBeInstanceOf(AuthError)
    await expect(requireUser(req, { client })).rejects.toMatchObject({
      code: 'account_blocked',
      status: 403,
    })
  })

  it('rejects role and blocked_* fields via strict ProfileUpdateSchema and admin schemas', () => {
    expect(ProfileUpdateSchema.safeParse({ display_name: 'Test', role: 'super_admin' }).success).toBe(false)
    expect(ProfileUpdateSchema.safeParse({ display_name: 'Test', blocked_at: null }).success).toBe(false)
    expect(ProfileUpdateSchema.safeParse({ display_name: 'Test', blocked_reason: '' }).success).toBe(false)
    expect(ProfileUpdateSchema.safeParse({ display_name: 'Test', session_revoked_after: null }).success).toBe(false)
    expect(BlockUserSchema.safeParse({ reason: 'abuse', extra: true }).success).toBe(false)
    expect(StatsFilterQuerySchema.safeParse({ period: '30d', unknownKey: '1' }).success).toBe(false)
  })
})
