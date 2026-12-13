import { redactPII } from '../../../src/lib/pii.js'
import { json } from '../http.js'
import { enforceAdminRateLimit } from '../rateLimit.js'
import { adminClient } from '../supabase.js'
import { writeAdminAuditLog } from './audit.js'
import { requireRole } from './auth.js'
import { LogsQuerySchema, parseQuery } from './schemas.js'

const LOG_ROLES = ['super_admin', 'admin'] // Moderators have NO access to raw logs.

export async function listScamChecksLog(request, { requestId }) {
  const actor = await requireRole(request, LOG_ROLES)
  await enforceAdminRateLimit(actor.id, 'admin_read')
  const query = parseQuery(request, LogsQuerySchema)

  const db = adminClient()
  const fromIdx = (query.page - 1) * query.limit
  const toIdx = fromIdx + query.limit - 1

  let req = db
    .from('scam_checks')
    .select('id, user_id, locale, input_text, verdict, risk_score, analysis, created_at', { count: 'exact' })
    .order('created_at', { ascending: false })
    .range(fromIdx, toIdx)

  if (query.locale !== 'all') req = req.eq('locale', query.locale)
  if (query.verdict !== 'all') req = req.eq('verdict', query.verdict)
  if (query.from) req = req.gte('created_at', query.from)
  if (query.to) req = req.lte('created_at', query.to)

  const { data, count, error } = await req
  if (error) throw error

  await writeAdminAuditLog({
    actor,
    action: 'logs.scam_checks.view',
    targetType: 'scam_checks',
    diff: { page: query.page, limit: query.limit, verdict: query.verdict, locale: query.locale },
    request,
    requestId,
  })

  const total = count ?? 0
  return json(200, {
    items: (data ?? []).map((row) => ({
      id: row.id,
      userId: row.user_id,
      locale: row.locale,
      inputPreview: redactPII(row.input_text ?? '').slice(0, 260),
      verdict: row.verdict,
      riskScore: row.risk_score,
      headline: row.analysis?.headline ?? null,
      impersonatedEntity: row.analysis?.impersonatedEntity ?? null,
      redFlagsCount: Array.isArray(row.analysis?.redFlags) ? row.analysis.redFlags.length : 0,
      createdAt: row.created_at,
    })),
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  })
}

export async function listAiCallsLog(request, { requestId }) {
  const actor = await requireRole(request, LOG_ROLES)
  await enforceAdminRateLimit(actor.id, 'admin_read')
  const query = parseQuery(request, LogsQuerySchema)

  const db = adminClient()
  const fromIdx = (query.page - 1) * query.limit
  const toIdx = fromIdx + query.limit - 1

  let req = db
    .from('ai_call_sessions')
    .select('id, user_id, persona_id, locale, status, score, turns, debrief, created_at, completed_at', {
      count: 'exact',
    })
    .order('created_at', { ascending: false })
    .range(fromIdx, toIdx)

  if (query.locale !== 'all') req = req.eq('locale', query.locale)
  if (query.status !== 'all') req = req.eq('status', query.status)
  if (query.personaId) req = req.eq('persona_id', query.personaId)
  if (query.from) req = req.gte('created_at', query.from)
  if (query.to) req = req.lte('created_at', query.to)

  const { data, count, error } = await req
  if (error) throw error

  await writeAdminAuditLog({
    actor,
    action: 'logs.ai_calls.view',
    targetType: 'ai_call_sessions',
    diff: { page: query.page, limit: query.limit, status: query.status, personaId: query.personaId || null },
    request,
    requestId,
  })

  const total = count ?? 0
  return json(200, {
    items: (data ?? []).map((row) => {
      const turns = Array.isArray(row.turns) ? row.turns : []
      const userTurns = turns.filter((t) => t?.role === 'user').length
      return {
        id: row.id,
        userId: row.user_id,
        personaId: row.persona_id,
        locale: row.locale,
        status: row.status,
        score: row.score,
        userTurns,
        summary: row.debrief?.summary ?? null,
        createdAt: row.created_at,
        completedAt: row.completed_at,
      }
    }),
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  })
}

export async function listAiUsageLog(request, { requestId }) {
  const actor = await requireRole(request, LOG_ROLES)
  await enforceAdminRateLimit(actor.id, 'admin_read')
  const query = parseQuery(request, LogsQuerySchema)

  const db = adminClient()
  const fromIdx = (query.page - 1) * query.limit
  const toIdx = fromIdx + query.limit - 1

  let req = db
    .from('ai_usage')
    .select('id, user_id, feature, created_at', { count: 'exact' })
    .order('created_at', { ascending: false })
    .range(fromIdx, toIdx)

  if (query.feature !== 'all') req = req.eq('feature', query.feature)
  if (query.from) req = req.gte('created_at', query.from)
  if (query.to) req = req.lte('created_at', query.to)

  const { data, count, error } = await req
  if (error) throw error

  await writeAdminAuditLog({
    actor,
    action: 'logs.ai_usage.view',
    targetType: 'ai_usage',
    diff: { page: query.page, limit: query.limit, feature: query.feature },
    request,
    requestId,
  })

  const total = count ?? 0
  return json(200, {
    items: (data ?? []).map((row) => ({
      id: row.id,
      userId: row.user_id,
      feature: row.feature,
      createdAt: row.created_at,
    })),
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  })
}

export async function listAuditLog(request, { requestId }) {
  const actor = await requireRole(request, LOG_ROLES)
  await enforceAdminRateLimit(actor.id, 'admin_read')
  const query = parseQuery(request, LogsQuerySchema)

  const db = adminClient()
  const fromIdx = (query.page - 1) * query.limit
  const toIdx = fromIdx + query.limit - 1

  let req = db
    .from('admin_audit_log')
    .select('id, actor_id, actor_role, action, target_type, target_id, diff, ip, user_agent, request_id, created_at', {
      count: 'exact',
    })
    .order('created_at', { ascending: false })
    .range(fromIdx, toIdx)

  if (query.action) req = req.eq('action', query.action)
  if (query.from) req = req.gte('created_at', query.from)
  if (query.to) req = req.lte('created_at', query.to)

  const { data, count, error } = await req
  if (error) throw error

  // Audit viewing the audit log as well.
  await writeAdminAuditLog({
    actor,
    action: 'logs.audit.view',
    targetType: 'admin_audit_log',
    diff: { page: query.page, limit: query.limit, actionFilter: query.action || null },
    request,
    requestId,
  })

  const total = count ?? 0
  return json(200, {
    items: (data ?? []).map((row) => ({
      id: row.id,
      actorId: row.actor_id,
      actorRole: row.actor_role,
      action: row.action,
      targetType: row.target_type,
      targetId: row.target_id,
      diff: row.diff,
      ip: row.ip,
      userAgent: row.user_agent,
      requestId: row.request_id,
      createdAt: row.created_at,
    })),
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  })
}
