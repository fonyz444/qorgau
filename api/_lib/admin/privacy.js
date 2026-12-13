export const MIN_K_ANONYMITY = 5

const FORBIDDEN_PII_KEYS = new Set([
  'email',
  'display_name',
  'displayName',
  'input_text',
  'inputText',
  'turns',
  'user_id',
  'userId',
  'phone',
  'ip',
])

/**
 * Returns true when a group count falls below k-anonymity threshold (k >= 5).
 */
export function isBelowKThreshold(n, minK = MIN_K_ANONYMITY) {
  return typeof n !== 'number' || !Number.isFinite(n) || n < minK
}

/**
 * Enforces k >= 5 on a single aggregate bucket without leaking exact counts < k.
 * Non-metric label fields in `preserveKeys` remain visible; all metrics become null.
 */
export function guardAggregateBucket(
  bucket,
  { countKey = 'n', preserveKeys = ['key', 'label', 'id', 'bucket', 'type', 'personaId', 'sign', 'stage'], minK = MIN_K_ANONYMITY } = {},
) {
  if (!bucket || typeof bucket !== 'object') {
    return { suppressed: true, reason: 'insufficient_data', minK, [countKey]: null }
  }

  const rawCount = Number(bucket[countKey])
  if (isBelowKThreshold(rawCount, minK)) {
    const safe = {}
    for (const key of preserveKeys) {
      if (bucket[key] !== undefined && !FORBIDDEN_PII_KEYS.has(key)) {
        safe[key] = bucket[key]
      }
    }
    return {
      ...safe,
      [countKey]: null,
      suppressed: true,
      reason: 'insufficient_data',
      minK,
    }
  }

  const clean = {}
  for (const [k, v] of Object.entries(bucket)) {
    if (!FORBIDDEN_PII_KEYS.has(k)) {
      clean[k] = v
    }
  }

  return {
    ...clean,
    [countKey]: rawCount,
    suppressed: false,
  }
}

/**
 * Enforces k >= 5 across an array of aggregate buckets.
 */
export function guardAggregateSeries(rows, options = {}) {
  if (!Array.isArray(rows)) return []
  return rows.map((row) => guardAggregateBucket(row, options))
}

/**
 * Defense-in-depth recursive check that strips any accidentally included PII keys from stats payloads.
 */
export function stripStatsPii(value) {
  if (value === null || value === undefined || typeof value !== 'object') return value
  if (Array.isArray(value)) return value.map((item) => stripStatsPii(item))
  const out = {}
  for (const [k, v] of Object.entries(value)) {
    if (FORBIDDEN_PII_KEYS.has(k)) continue
    out[k] = stripStatsPii(v)
  }
  return out
}
