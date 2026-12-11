import { adminClient } from './supabase.js'

export class AuthError extends Error {
  constructor(code, message = code) {
    super(message)
    this.name = 'AuthError'
    this.code = code
  }
}

/**
 * Extracts and verifies a Supabase Bearer JWT using local JWKS verification (getClaims).
 * Returns { id, email, token } or throws AuthError.
 */
export async function requireUser(request) {
  const header = request.headers.get('authorization') || ''
  const match = header.match(/^Bearer\s+(.+)$/i)
  const token = match?.[1]?.trim()

  if (!token) {
    throw new AuthError('missing_token', 'Authorization Bearer token is required')
  }

  const client = adminClient()
  const { data, error } = await client.auth.getClaims(token)

  if (error || !data?.claims?.sub) {
    throw new AuthError('invalid_token', 'Invalid or expired access token')
  }

  return {
    id: data.claims.sub,
    email: typeof data.claims.email === 'string' ? data.claims.email : null,
    token,
  }
}
