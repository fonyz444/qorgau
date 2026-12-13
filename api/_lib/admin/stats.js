import { json, parseJsonBody } from '../http.js'
import { enforceAdminRateLimit } from '../rateLimit.js'
import { adminClient } from '../supabase.js'
import { writeAdminAuditLog } from './audit.js'
import { ADMIN_ROLES, requireRole } from './auth.js'
import { withStatsCache } from './cache.js'
import { buildAnalyticsCsv } from './csv.js'
import { applyComplementarySuppression, MIN_K_ANONYMITY, stripStatsPii } from './privacy.js'
import {
  parseQuery,
  StatsExportPngSchema,
  StatsExportQuerySchema,
  StatsFilterQuerySchema,
} from './schemas.js'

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

async function runOverviewSliceEndpoint(request, { metric, sliceKey = null, requestId }) {
  // 1. requireUser -> requireRole -> ADMIN_EMAILS -> Google amr -> REQUIRE_MFA (aal2) -> TTL
  const actor = await requireRole(request, ADMIN_ROLES)

  // 2. Strict admin rate limit
  await enforceAdminRateLimit(actor.id, 'admin_stats')

  // 3. Zod validation (.strict()) of period & slices
  const filters = parseQuery(request, StatsFilterQuerySchema)
  const window = resolvePeriodWindow(filters)

  // 4. Shared cached overview (5–15 min TTL) with cross-metric complementary suppression applied
  const cacheKey = buildCacheKey('overview', window)
  const { data: overviewData, cached, ttlSeconds } = await withStatsCache(cacheKey, () =>
    computeOverviewPayload(adminClient(), window),
  )

  const responseData = sliceKey ? overviewData?.[sliceKey] ?? null : overviewData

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
      data: stripStatsPii(responseData),
    },
    {
      'Cache-Control': `private, max-age=${ttlSeconds}`,
    },
  )
}

export async function getStatsFunnel(request, ctx) {
  return runOverviewSliceEndpoint(request, { metric: 'funnel', sliceKey: 'funnel', requestId: ctx.requestId })
}

export async function getStatsScores(request, ctx) {
  return runOverviewSliceEndpoint(request, { metric: 'scores', sliceKey: 'scores', requestId: ctx.requestId })
}

export async function getStatsScenarioErrors(request, ctx) {
  return runOverviewSliceEndpoint(request, {
    metric: 'scenario_errors',
    sliceKey: 'scenarioErrors',
    requestId: ctx.requestId,
  })
}

export async function getStatsMissedSigns(request, ctx) {
  return runOverviewSliceEndpoint(request, {
    metric: 'missed_signs',
    sliceKey: 'missedSigns',
    requestId: ctx.requestId,
  })
}

export async function getStatsAiCalls(request, ctx) {
  return runOverviewSliceEndpoint(request, { metric: 'ai_calls', sliceKey: 'aiCalls', requestId: ctx.requestId })
}

export async function getStatsScanner(request, ctx) {
  return runOverviewSliceEndpoint(request, { metric: 'scanner', sliceKey: 'scanner', requestId: ctx.requestId })
}

export async function getStatsSkillRetention(request, ctx) {
  return runOverviewSliceEndpoint(request, {
    metric: 'skill_retention',
    sliceKey: 'skillRetention',
    requestId: ctx.requestId,
  })
}

async function computeOverviewPayload(db, w) {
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

  return applyComplementarySuppression({
    funnel,
    scores,
    scenarioErrors,
    missedSigns,
    aiCalls,
    scanner,
    skillRetention,
  })
}

export async function getStatsOverview(request, ctx) {
  return runOverviewSliceEndpoint(request, { metric: 'overview', sliceKey: null, requestId: ctx.requestId })
}

/**
 * Server-generated CSV export of k-anonymized aggregates ONLY.
 * Uses dedicated `admin_export` rate-limit bucket and logs `stats.export` to admin_audit_log.
 */
export async function exportStatsCsv(request, { requestId }) {
  const actor = await requireRole(request, ADMIN_ROLES)
  await enforceAdminRateLimit(actor.id, 'admin_export')

  const params = parseQuery(request, StatsExportQuerySchema)
  const window = resolvePeriodWindow(params)
  const cacheKey = buildCacheKey('overview', window)

  const { data, cached } = await withStatsCache(cacheKey, () => computeOverviewPayload(adminClient(), window))
  const safeData = stripStatsPii(data)
  const csv = buildAnalyticsCsv({
    section: params.section,
    filters: window,
    data: safeData,
  })

  await writeAdminAuditLog({
    actor,
    action: 'stats.export',
    targetType: `stats.${params.section}`,
    diff: {
      format: 'csv',
      section: params.section,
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

  const filename = `qorgau-analytics-${params.section}-${window.period}.csv`
  return new Response(csv, {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  })
}

/**
 * Authorizes, rate-limits (`admin_export`), and audits (`stats.export`) a client-side PNG chart export.
 */
export async function authorizeStatsPngExport(request, { requestId }) {
  const actor = await requireRole(request, ADMIN_ROLES)
  await enforceAdminRateLimit(actor.id, 'admin_export')
  const body = StatsExportPngSchema.parse(await parseJsonBody(request))
  const window = resolvePeriodWindow(body)

  await writeAdminAuditLog({
    actor,
    action: 'stats.export',
    targetType: `stats.${body.section}`,
    targetId: body.chartId,
    diff: {
      format: 'png',
      section: body.section,
      chartId: body.chartId,
      period: window.period,
      from: window.from,
      to: window.to,
      locale: window.locale,
      simulationId: window.simulationId,
    },
    request,
    requestId,
  })

  return json(200, { ok: true, audited: true })
}
