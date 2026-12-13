import { getCache } from '@vercel/functions'

const MIN_TTL_SECONDS = 300 // 5 minutes
const MAX_TTL_SECONDS = 900 // 15 minutes
const DEFAULT_TTL_SECONDS = 600 // 10 minutes

const localFallbackCache = new Map()

export function getStatsCacheTtlSeconds(env = process.env) {
  const parsed = Number.parseInt(String(env.ADMIN_STATS_CACHE_TTL_SECONDS ?? ''), 10)
  if (!Number.isFinite(parsed)) return DEFAULT_TTL_SECONDS
  return Math.max(MIN_TTL_SECONDS, Math.min(MAX_TTL_SECONDS, parsed))
}

function getLocalCached(key) {
  const entry = localFallbackCache.get(key)
  if (!entry) return null
  if (Date.now() > entry.expiresAt) {
    localFallbackCache.delete(key)
    return null
  }
  return entry.value
}

function setLocalCached(key, value, ttlSeconds) {
  if (localFallbackCache.size > 200) {
    const firstKey = localFallbackCache.keys().next().value
    if (firstKey) localFallbackCache.delete(firstKey)
  }
  localFallbackCache.set(key, {
    value,
    expiresAt: Date.now() + ttlSeconds * 1000,
  })
}

/**
 * Reads or computes an aggregated stats payload with a 5–15 minute TTL.
 * Uses Vercel Runtime Cache (`@vercel/functions`) in production with automatic local fallback.
 * NOTE: Callers must ALWAYS log `stats.view` to admin_audit_log even when `cached === true`.
 */
export async function withStatsCache(cacheKey, computeFn, { ttlSeconds = getStatsCacheTtlSeconds(), tags = ['admin-stats'] } = {}) {
  const fullKey = `qorgau:admin:stats:${cacheKey}`

  // 1. Try Vercel Runtime Cache when available.
  try {
    const runtimeCache = getCache()
    if (runtimeCache && typeof runtimeCache.get === 'function') {
      const hit = await runtimeCache.get(fullKey)
      if (hit !== null && hit !== undefined) {
        return { data: hit, cached: true, ttlSeconds }
      }
      const computed = await computeFn()
      await runtimeCache.set(fullKey, computed, { ttl: ttlSeconds, tags })
      return { data: computed, cached: false, ttlSeconds }
    }
  } catch {
    // Runtime cache unavailable in local dev / Vitest — fall back safely.
  }

  // 2. Local fallback cache (dev / unit tests).
  const localHit = getLocalCached(fullKey)
  if (localHit !== null) {
    return { data: localHit, cached: true, ttlSeconds }
  }

  const computed = await computeFn()
  setLocalCached(fullKey, computed, ttlSeconds)
  return { data: computed, cached: false, ttlSeconds }
}

export function clearLocalStatsCache() {
  localFallbackCache.clear()
}
