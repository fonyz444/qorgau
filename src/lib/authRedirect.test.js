import { describe, expect, it } from 'vitest'
import { sanitizePostAuthRedirect } from './authRedirect.js'

describe('sanitizePostAuthRedirect (AuthCallbackPage open-redirect defense)', () => {
  it('blocks external URLs, protocol-relative URLs, backslash tricks, and path traversal', () => {
    expect(sanitizePostAuthRedirect('//evil.com')).toBe('/account')
    expect(sanitizePostAuthRedirect('https://evil.com')).toBe('/account')
    expect(sanitizePostAuthRedirect('http://evil.com/admin')).toBe('/account')
    expect(sanitizePostAuthRedirect('/\\evil.com')).toBe('/account')
    expect(sanitizePostAuthRedirect('/admin/../x')).toBe('/account')
    expect(sanitizePostAuthRedirect('/admin/%2e%2e/x')).toBe('/account')
    expect(sanitizePostAuthRedirect('/admin/users?next=https://evil.com')).toBe('/account')
    expect(sanitizePostAuthRedirect('/admin\\users')).toBe('/account')
    expect(sanitizePostAuthRedirect('/profile')).toBe('/account')
    expect(sanitizePostAuthRedirect('')).toBe('/account')
    expect(sanitizePostAuthRedirect(null)).toBe('/account')
  })

  it('allows only clean /admin and /admin/* routes', () => {
    expect(sanitizePostAuthRedirect('/admin')).toBe('/admin')
    expect(sanitizePostAuthRedirect('/admin/users')).toBe('/admin/users')
    expect(sanitizePostAuthRedirect('/admin/content')).toBe('/admin/content')
    expect(sanitizePostAuthRedirect('/admin/logs')).toBe('/admin/logs')
    expect(sanitizePostAuthRedirect('/admin/roles')).toBe('/admin/roles')
  })
})
