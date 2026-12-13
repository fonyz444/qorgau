import { redactPII } from '../../../src/lib/pii.js'
import { adminClient } from '../supabase.js'

const SENSITIVE_KEY_PATTERN = /(password|secret|token|authorization|cookie|jwt|api[_-]?key|cvv|iin|private[_-]?key)/i
const EMAIL_PATTERN = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g
const MAX_DEPTH = 6
const MAX_STRING_LEN = 500

/**
 * Recursively redacts PII (card numbers, IINs via src/lib/pii.js, emails, and secret keys)
 * before persisting any diff payload into append-only admin_audit_log.
 */
export function sanitizeAuditDiff(value, depth = 0) {
  if (value === null || value === undefined) return value
  if (depth > MAX_DEPTH) return '[TRUNCATED]'

  if (typeof value === 'string') {
    const redacted = redactPII(value).replace(EMAIL_PATTERN, '[REDACTED-EMAIL]')
    return redacted.length > MAX_STRING_LEN ? `${redacted.slice(0, MAX_STRING_LEN)}…` : redacted
  }

  if (typeof value === 'number' || typeof value === 'boolean') {
    return value
  }

  if (Array.isArray(value)) {
    return value.slice(0, 50).map((item) => sanitizeAuditDiff(item, depth + 1))
  }

  if (typeof value === 'object') {
    const out = {}
    for (const [k, v] of Object.entries(value).slice(0, 50)) {
      if (SENSITIVE_KEY_PATTERN.test(k)) {
        out[k] = '[REDACTED]'
      } else {
        out[k] = sanitizeAuditDiff(v, depth + 1)
      }
    }
    return out
  }

  return String(value).slice(0, MAX_STRING_LEN)
}

export function extractRequestMeta(request) {
  const forwarded = request?.headers?.get?.('x-forwarded-for') || ''
  const firstIp = forwarded.split(',')[0]?.trim() || request?.headers?.get?.('x-real-ip')?.trim() || null
  const ua = request?.headers?.get?.('user-agent')?.trim() || null
  return {
    ip: firstIp ? firstIp.slice(0, 64) : null,
    userAgent: ua ? ua.slice(0, 400) : null,
  }
}

/**
 * Appends an immutable record to public.admin_audit_log (append-only).
 */
export async function writeAdminAuditLog({
  actor,
  action,
  targetType,
  targetId = null,
  diff = {},
  request = null,
  requestId = null,
  client = null,
}) {
  const db = client ?? adminClient()
  const { ip, userAgent } = extractRequestMeta(request)
  const sanitizedDiff = sanitizeAuditDiff(diff ?? {})

  const { error } = await db.from('admin_audit_log').insert({
    actor_id: actor.id,
    actor_role: actor.role,
    action: String(action).slice(0, 80),
    target_type: String(targetType).slice(0, 60),
    target_id: targetId === null || targetId === undefined ? null : String(targetId).slice(0, 128),
    diff: sanitizedDiff && typeof sanitizedDiff === 'object' ? sanitizedDiff : { value: sanitizedDiff },
    ip,
    user_agent: userAgent,
    request_id: requestId ? String(requestId).slice(0, 128) : null,
  })

  if (error) {
    console.error('[api/admin/audit] failed to write admin_audit_log:', error)
    throw error
  }
}
