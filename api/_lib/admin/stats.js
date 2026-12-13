import { json } from '../http.js'
import { enforceAdminRateLimit } from '../rateLimit.js'
import { adminClient } from '../supabase.js'
import { writeAdminAuditLog } from './audit.js'
import { ADMIN_ROLES, requireRole } from './auth.js'
import { withStatsCache } from './cache.js'
import { MIN_K_ANONYMITY, stripStatsPii } from './privacy.js'
import { parseQuery, StatsFilterQuerySchema } from './schemas.js'

const DAY_MS = 24 * 60 * 60 * 1000

/**
 * Resolves a validated period filter (`7d`, `30d`, `90d`, `all`, `custom`) into ISO timestamps.
 */
export function resolvePeriodWindow(filters, nowMs = Date.now()) {
  const toIso = filters.period === 'custom' && filters.to ? new Date(filters.to).toISOString() : new Date(nowMs).toISOString()
  let fromIso

  if (filters.period === '7d') {
    fromIso = new Date(nowMs - 7 * DAY_MS).toISOString()
  } else if (filters.period === '30d') {
    fromIso = new Date(nowMs - 30 * DAY_MS).toISOString()
  } else if (filters.period === '90d') {
    fromIso = new Date(nowMs - 90 * DAY_MS).toISOString()
  } else if (filters.period === 'custom' && filters.from) {
    fromIso = new Date(filters.from).toISOString()
  } else {
    // 'all'
    fromIso = null
  }

  return {
    period: filters.period,
    from: fromIso,
    to: filters.period === 'all' ? null : toIso,
    locale: filters.locale,
    simulationId: filters.simulationId,
  }
}

async function callStatsRpc(db, fnName, params) {
  const { data, error } = await db.rpc(fnName, params)
  if (error) {
    console.error(`[api/admin/stats] RPC ${fnName} failed:`, error)
    throw error
  }
  return stripStatsPii(data)
}

function buildCacheKey(metric, window) {
  // Bucket 'now' to 5-minute intervals for preset periods so consecutive requests hit cache cleanly.
  const fromKey = window.period === 'custom' ? window.from ?? 'null' : window.period
  const toKey = window.period === 'custom' ? window.to ?? 'null' : 'now'
  return `${metric}:p=${fromKey}:t=${toKey}:l=${window.locale}:s=${window.simulationId}`
}

async function runStatsEndpoint(request, { metric, requestId, compute }) {
  // 1. requireUser -> requireRole -> ADMIN_EMAILS -> Google amr -> REQUIRE_MFA (aal2) -> TTL
  const actor = await requireRole(request, ADMIN_ROLES)

  // 2. Strict admin rate limit
  await enforceAdminRateLimit(actor.id, 'admin_stats')

  // 3. Zod validation (.strict()) of period & slices
  const filters = parseQuery(request, StatsFilterQuerySchema)
  const window = resolvePeriodWindow(filters)

  // 4. Cached SQL RPC aggregation (5–15 min TTL)
  const cacheKey = buildCacheKey(metric, window)
  const { data, cached, ttlSeconds } = await withStatsCache(cacheKey, () => compute(adminClient(), window))

  // 5. ALWAYS record stats.view in append-only admin_audit_log — even on cache hit!
  await writeAdminAuditLog({
    actor,
    action: 'stats.view',
    targetType: `stats.${metric}`,
    diff: {
      period: window.period,
      from: window.from,
      to: window.to,
      locale: window.locale,
      simulationId: window.simulationId,
      cached,
    },
    request,
    requestId,
  })

  return json(
    200,
    {
      metric,
      filters: {
        period: window.period,
        from: window.from,
        to: window.to,
        locale: window.locale,
        simulationId: window.simulationId,
      },
      minK: MIN_K_ANONYMITY,
      cached,
      cacheTtlSeconds: ttlSeconds,
      generatedAt: new Date().toISOString(),
      data: stripStatsPii(data),
    },
    {
      'Cache-Control': `private, max-age=${ttlSeconds}`,
    },
  )
}

export async function getStatsFunnel(request, ctx) {
  return runStatsEndpoint(request, {
    metric: 'funnel',
    requestId: ctx.requestId,
    compute: (db, w) =>
      callStatsRpc(db, 'admin_stats_funnel', {
        p_from: w.from,
        p_to: w.to,
        p_locale: w.locale === 'all' ? null : w.locale,
      }),
  })
}

export async function getStatsScores(request, ctx) {
  return runStatsEndpoint(request, {
    metric: 'scores',
    requestId: ctx.requestId,
    compute: (db, w) =>
      callStatsRpc(db, 'admin_stats_scores', {
        p_from: w.from,
        p_to: w.to,
        p_locale: w.locale === 'all' ? null : w.locale,
        p_simulation_id: w.simulationId === 'all' ? null : w.simulationId,
      }),
  })
}

export async function getStatsScenarioErrors(request, ctx) {
  return runStatsEndpoint(request, {
    metric: 'scenario_errors',
    requestId: ctx.requestId,
    compute: (db, w) =>
      callStatsRpc(db, 'admin_stats_scenario_errors', {
        p_from: w.from,
        p_to: w.to,
        p_locale: w.locale === 'all' ? null : w.locale,
        p_simulation_id: w.simulationId === 'all' ? null : w.simulationId,
      }),
  })
}

export async function getStatsMissedSigns(request, ctx) {
  return runStatsEndpoint(request, {
    metric: 'missed_signs',
    requestId: ctx.requestId,
    compute: (db, w) =>
      callStatsRpc(db, 'admin_stats_missed_signs', {
        p_from: w.from,
        p_to: w.to,
        p_locale: w.locale === 'all' ? null : w.locale,
      }),
  })
}

export async function getStatsAiCalls(request, ctx) {
  return runStatsEndpoint(request, {
    metric: 'ai_calls',
    requestId: ctx.requestId,
    compute: (db, w) =>
      callStatsRpc(db, 'admin_stats_ai_calls', {
        p_from: w.from,
        p_to: w.to,
        p_locale: w.locale === 'all' ? null : w.locale,
      }),
  })
}

export async function getStatsScanner(request, ctx) {
  return runStatsEndpoint(request, {
    metric: 'scanner',
    requestId: ctx.requestId,
    compute: (db, w) =>
      callStatsRpc(db, 'admin_stats_scanner', {
        p_from: w.from,
        p_to: w.to,
        p_locale: w.locale === 'all' ? null : w.locale,
      }),
  })
}

export async function getStatsSkillRetention(request, ctx) {
  return runStatsEndpoint(request, {
    metric: 'skill_retention',
    requestId: ctx.requestId,
    compute: (db, w) =>
      callStatsRpc(db, 'admin_stats_skill_retention', {
        p_from: w.from,
        p_to: w.to,
        p_locale: w.locale === 'all' ? null : w.locale,
        p_simulation_id: w.simulationId === 'all' ? null : w.simulationId,
      }),
  })
}

export async function getStatsOverview(request, ctx) {
  return runStatsEndpoint(request, {
    metric: 'overview',
    requestId: ctx.requestId,
    compute: async (db, w) => {
      const localeParam = w.locale === 'all' ? null : w.locale
      const simParam = w.simulationId === 'all' ? null : w.simulationId

      const [funnel, scores, scenarioErrors, missedSigns, aiCalls, scanner, skillRetention] = await Promise.all([
        callStatsRpc(db, 'admin_stats_funnel', { p_from: w.from, p_to: w.to, p_locale: localeParam }),
        callStatsRpc(db, 'admin_stats_scores', {
          p_from: w.from,
          p_to: w.to,
          p_locale: localeParam,
          p_simulation_id: simParam,
        }),
        callStatsRpc(db, 'admin_stats_scenario_errors', {
          p_from: w.from,
          p_to: w.to,
          p_locale: localeParam,
          p_simulation_id: simParam,
        }),
        callStatsRpc(db, 'admin_stats_missed_signs', { p_from: w.from, p_to: w.to, p_locale: localeParam }),
        callStatsRpc(db, 'admin_stats_ai_calls', { p_from: w.from, p_to: w.to, p_locale: localeParam }),
        callStatsRpc(db, 'admin_stats_scanner', { p_from: w.from, p_to: w.to, p_locale: localeParam }),
        callStatsRpc(db, 'admin_stats_skill_retention', {
          p_from: w.from,
          p_to: w.to,
          p_locale: localeParam,
          p_simulation_id: simParam,
        }),
      ])

      return {
        funnel,
        scores,
        scenarioErrors,
        missedSigns,
        aiCalls,
        scanner,
        skillRetention,
      }
    },
  })
}
