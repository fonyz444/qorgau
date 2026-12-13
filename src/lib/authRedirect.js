const ALLOWED_ADMIN_PATH_PATTERN = /^\/admin(?:\/[a-z0-9-]+)*$/i
const DEFAULT_POST_AUTH_PATH = '/account'

/**
 * Strictly validates a post-OAuth redirect path stored in sessionStorage.
 * Blocks open redirects (`//evil.com`, `https://...`, `/\evil.com`), path traversal
 * (`/admin/../x`, encoded `%2e` / `%5c`), and non-admin arbitrary paths.
 * Returns only clean `/admin` or `/admin/<segment>` paths; otherwise falls back to `/account`.
 */
export function sanitizePostAuthRedirect(raw) {
  if (typeof raw !== 'string') return DEFAULT_POST_AUTH_PATH
  const trimmed = raw.trim()
  if (!trimmed) return DEFAULT_POST_AUTH_PATH

  // Reject any backslash, protocol, double-slash, dot-segments, query/hash smuggling, or percent-encoding tricks.
  if (
    trimmed.includes('\\') ||
    trimmed.includes('//') ||
    trimmed.includes('..') ||
    trimmed.includes('%') ||
    trimmed.includes('?') ||
    trimmed.includes('#') ||
    /[\r\n\t\0]/.test(trimmed)
  ) {
    return DEFAULT_POST_AUTH_PATH
  }

  // Must match strict `/admin` or `/admin/<alphanumeric-segment>` allowlist.
  if (!ALLOWED_ADMIN_PATH_PATTERN.test(trimmed)) {
    return DEFAULT_POST_AUTH_PATH
  }

  return trimmed
}
