import { HttpError } from './http.js'
import { adminClient } from './supabase.js'

export const HOURLY_LIMITS = {
  check_scam: 30,
  scam_call: 80,
  generate_scenario: 20,
  tts: 120,
}

const WINDOW_MS = 60 * 60 * 1000

/**
 * Enforces per-user hourly AI usage quotas stored in public.ai_usage.
 */
export async function enforceAiRateLimit(userId, feature) {
  const limit = HOURLY_LIMITS[feature] ?? 30
  const since = new Date(Date.now() - WINDOW_MS).toISOString()
  const admin = adminClient()

  const { count, error: countError } = await admin
    .from('ai_usage')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .eq('feature', feature)
    .gte('created_at', since)

  if (countError) {
    console.error('[api/rateLimit] failed to read ai_usage:', countError)
    throw countError
  }

  if ((count ?? 0) >= limit) {
    throw new HttpError(
      429,
      'rate_limited',
      `Hourly AI limit (${limit}/hr) reached for ${feature}. Please try again later.`,
    )
  }

  const { error: insertError } = await admin.from('ai_usage').insert({
    user_id: userId,
    feature,
  })

  if (insertError) {
    console.error('[api/rateLimit] failed to record ai_usage:', insertError)
    throw insertError
  }
}

export const ADMIN_RATE_LIMITS = {
  admin_read: 60,
  admin_write: 20,
  admin_danger: 10,
  admin_stats: 45,
  admin_export: 15,
}

const ADMIN_WINDOW_MS = 10 * 60 * 1000 // 10 minutes

/**
 * Enforces stricter per-admin sliding-window rate limits stored in public.admin_rate_limits.
 */
export async function enforceAdminRateLimit(userId, bucket, { admin } = {}) {
  const limit = ADMIN_RATE_LIMITS[bucket]
  if (!limit) {
    throw new HttpError(500, 'invalid_rate_limit_bucket', `Unknown admin rate-limit bucket: ${bucket}`)
  }

  const since = new Date(Date.now() - ADMIN_WINDOW_MS).toISOString()
  const db = admin ?? adminClient()

  const { count, error: countError } = await db
    .from('admin_rate_limits')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .eq('bucket', bucket)
    .gte('created_at', since)

  if (countError) {
    console.error('[api/rateLimit] failed to read admin_rate_limits:', countError)
    throw countError
  }

  if ((count ?? 0) >= limit) {
    throw new HttpError(
      429,
      'rate_limited',
      `Admin rate limit (${limit}/10min) reached for ${bucket}. Please slow down.`,
    )
  }

  const { error: insertError } = await db.from('admin_rate_limits').insert({
    user_id: userId,
    bucket,
  })

  if (insertError) {
    console.error('[api/rateLimit] failed to record admin_rate_limits:', insertError)
    throw insertError
  }
}
