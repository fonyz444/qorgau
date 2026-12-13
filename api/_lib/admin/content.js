import { HttpError, json, parseJsonBody } from '../http.js'
import { enforceAdminRateLimit } from '../rateLimit.js'
import { adminClient } from '../supabase.js'
import { writeAdminAuditLog } from './audit.js'
import { requireRole } from './auth.js'
import {
  parseQuery,
  ScenarioCreateSchema,
  ScenariosQuerySchema,
  ScenarioUpdateSchema,
  SimulationCreateSchema,
  SimulationUpdateSchema,
  SlugIdSchema,
} from './schemas.js'

const CONTENT_EDIT_ROLES = ['super_admin', 'admin', 'moderator']
const CONTENT_DELETE_ROLES = ['super_admin', 'admin'] // Point #5: moderator cannot delete!

// --- Simulations CRUD ---

export async function listSimulations(request) {
  const actor = await requireRole(request, CONTENT_EDIT_ROLES)
  await enforceAdminRateLimit(actor.id, 'admin_read')

  const db = adminClient()
  const [{ data: sims, error: simsErr }, { data: scens, error: scensErr }] = await Promise.all([
    db.from('simulations').select('id, icon, enabled, sort_order').order('sort_order', { ascending: true }),
    db.from('scenarios').select('simulation_id, status'),
  ])

  if (simsErr) throw simsErr
  if (scensErr) throw scensErr

  const counts = new Map()
  for (const s of scens ?? []) {
    const cur = counts.get(s.simulation_id) ?? { total: 0, published: 0, draft: 0, archived: 0 }
    cur.total += 1
    if (s.status in cur) cur[s.status] += 1
    counts.set(s.simulation_id, cur)
  }

  return json(200, {
    simulations: (sims ?? []).map((sim) => ({
      ...sim,
      scenarios: counts.get(sim.id) ?? { total: 0, published: 0, draft: 0, archived: 0 },
    })),
  })
}

export async function createSimulation(request, { requestId }) {
  const actor = await requireRole(request, CONTENT_EDIT_ROLES)
  await enforceAdminRateLimit(actor.id, 'admin_write')
  const body = SimulationCreateSchema.parse(await parseJsonBody(request))

  const db = adminClient()
  const { data: created, error } = await db
    .from('simulations')
    .insert(body)
    .select('id, icon, enabled, sort_order')
    .single()

  if (error) {
    if (error.code === '23505') {
      throw new HttpError(409, 'duplicate_simulation', `Simulation "${body.id}" already exists`)
    }
    throw error
  }

  await writeAdminAuditLog({
    actor,
    action: 'simulations.create',
    targetType: 'simulation',
    targetId: created.id,
    diff: { after: created },
    request,
    requestId,
  })

  return json(201, { simulation: created })
}

export async function updateSimulation(request, { params, requestId }) {
  const actor = await requireRole(request, CONTENT_EDIT_ROLES)
  await enforceAdminRateLimit(actor.id, 'admin_write')
  const simId = SlugIdSchema.parse(params.id)
  const updates = SimulationUpdateSchema.parse(await parseJsonBody(request))

  const db = adminClient()
  const { data: existing, error: fetchErr } = await db
    .from('simulations')
    .select('id, icon, enabled, sort_order')
    .eq('id', simId)
    .maybeSingle()

  if (fetchErr) throw fetchErr
  if (!existing) {
    throw new HttpError(404, 'simulation_not_found', `Simulation "${simId}" not found`)
  }

  const { data: updated, error: updateErr } = await db
    .from('simulations')
    .update(updates)
    .eq('id', simId)
    .select('id, icon, enabled, sort_order')
    .single()

  if (updateErr) throw updateErr

  await writeAdminAuditLog({
    actor,
    action: 'simulations.update',
    targetType: 'simulation',
    targetId: simId,
    diff: { before: existing, after: updated },
    request,
    requestId,
  })

  return json(200, { simulation: updated })
}

export async function deleteSimulation(request, { params, requestId }) {
  // Strictly admin & super_admin + recent Google re-auth.
  const actor = await requireRole(request, CONTENT_DELETE_ROLES, { requireReauth: true })
  await enforceAdminRateLimit(actor.id, 'admin_danger')
  const simId = SlugIdSchema.parse(params.id)

  const db = adminClient()
  const { data: existing, error: fetchErr } = await db
    .from('simulations')
    .select('id, icon, enabled, sort_order')
    .eq('id', simId)
    .maybeSingle()

  if (fetchErr) throw fetchErr
  if (!existing) {
    throw new HttpError(404, 'simulation_not_found', `Simulation "${simId}" not found`)
  }

  const { error: delErr } = await db.from('simulations').delete().eq('id', simId)
  if (delErr) throw delErr

  await writeAdminAuditLog({
    actor,
    action: 'simulations.delete',
    targetType: 'simulation',
    targetId: simId,
    diff: { before: existing },
    request,
    requestId,
  })

  return json(200, { ok: true, deletedId: simId })
}

// --- Scenarios CRUD & Moderation (curated + ai_generated) ---

export async function listScenarios(request) {
  const actor = await requireRole(request, CONTENT_EDIT_ROLES)
  await enforceAdminRateLimit(actor.id, 'admin_read')
  const query = parseQuery(request, ScenariosQuerySchema)

  const db = adminClient()
  let req = db
    .from('scenarios')
    .select('id, simulation_id, source, status, sort_order, content, created_by, created_at', { count: 'exact' })
    .order('simulation_id', { ascending: true })
    .order('sort_order', { ascending: true })
    .order('created_at', { ascending: false })

  if (query.simulationId) req = req.eq('simulation_id', query.simulationId)
  if (query.status !== 'all') req = req.eq('status', query.status)
  if (query.source !== 'all') req = req.eq('source', query.source)

  const { data, error } = await req
  if (error) throw error

  const qLower = query.q.toLowerCase()
  const filtered = (data ?? []).filter((row) => {
    if (!qLower) return true
    const hay = `${row.id} ${row.simulation_id} ${row.content?.en?.title ?? ''} ${row.content?.ru?.title ?? ''} ${row.content?.kk?.title ?? ''}`.toLowerCase()
    return hay.includes(qLower)
  })

  const total = filtered.length
  const start = (query.page - 1) * query.limit
  const items = filtered.slice(start, start + query.limit)

  return json(200, {
    scenarios: items,
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  })
}

export async function createScenario(request, { requestId }) {
  const actor = await requireRole(request, CONTENT_EDIT_ROLES)
  await enforceAdminRateLimit(actor.id, 'admin_write')
  const body = ScenarioCreateSchema.parse(await parseJsonBody(request))

  // Ensure content scenario id matches top-level row id for grading consistency.
  const normalizedContent = {
    en: { ...body.content.en, id: body.id },
    ...(body.content.kk ? { kk: { ...body.content.kk, id: body.id } } : {}),
    ...(body.content.ru ? { ru: { ...body.content.ru, id: body.id } } : {}),
  }

  const db = adminClient()
  const { data: created, error } = await db
    .from('scenarios')
    .insert({
      id: body.id,
      simulation_id: body.simulation_id,
      source: body.source,
      status: body.status,
      sort_order: body.sort_order,
      content: normalizedContent,
      created_by: actor.id,
    })
    .select('id, simulation_id, source, status, sort_order, content, created_by, created_at')
    .single()

  if (error) {
    if (error.code === '23505') {
      throw new HttpError(409, 'duplicate_scenario', `Scenario "${body.id}" already exists`)
    }
    if (error.code === '23503') {
      throw new HttpError(400, 'invalid_simulation', `Simulation "${body.simulation_id}" does not exist`)
    }
    throw error
  }

  await writeAdminAuditLog({
    actor,
    action: 'scenarios.create',
    targetType: 'scenario',
    targetId: created.id,
    diff: {
      after: {
        simulation_id: created.simulation_id,
        source: created.source,
        status: created.status,
        titleEn: created.content?.en?.title ?? null,
      },
    },
    request,
    requestId,
  })

  return json(201, { scenario: created })
}

export async function updateScenario(request, { params, requestId }) {
  const actor = await requireRole(request, CONTENT_EDIT_ROLES)
  await enforceAdminRateLimit(actor.id, 'admin_write')
  const scenarioId = SlugIdSchema.parse(params.id)
  const updates = ScenarioUpdateSchema.parse(await parseJsonBody(request))

  const db = adminClient()
  const { data: existing, error: fetchErr } = await db
    .from('scenarios')
    .select('id, simulation_id, source, status, sort_order, content')
    .eq('id', scenarioId)
    .maybeSingle()

  if (fetchErr) throw fetchErr
  if (!existing) {
    throw new HttpError(404, 'scenario_not_found', `Scenario "${scenarioId}" not found`)
  }

  const patch = {}
  if (updates.simulation_id !== undefined) patch.simulation_id = updates.simulation_id
  if (updates.status !== undefined) patch.status = updates.status
  if (updates.sort_order !== undefined) patch.sort_order = updates.sort_order
  if (updates.content !== undefined) {
    patch.content = {
      en: { ...updates.content.en, id: scenarioId },
      ...(updates.content.kk ? { kk: { ...updates.content.kk, id: scenarioId } } : {}),
      ...(updates.content.ru ? { ru: { ...updates.content.ru, id: scenarioId } } : {}),
    }
  }

  const { data: updated, error: updateErr } = await db
    .from('scenarios')
    .update(patch)
    .eq('id', scenarioId)
    .select('id, simulation_id, source, status, sort_order, content, created_by, created_at')
    .single()

  if (updateErr) throw updateErr

  const isModerationOnly =
    updates.status !== undefined &&
    updates.content === undefined &&
    updates.simulation_id === undefined &&
    updates.sort_order === undefined

  await writeAdminAuditLog({
    actor,
    action: isModerationOnly ? 'scenarios.moderate' : 'scenarios.update',
    targetType: 'scenario',
    targetId: scenarioId,
    diff: {
      before: {
        simulation_id: existing.simulation_id,
        status: existing.status,
        sort_order: existing.sort_order,
        titleEn: existing.content?.en?.title ?? null,
      },
      after: {
        simulation_id: updated.simulation_id,
        status: updated.status,
        sort_order: updated.sort_order,
        titleEn: updated.content?.en?.title ?? null,
      },
    },
    request,
    requestId,
  })

  return json(200, { scenario: updated })
}

export async function deleteScenario(request, { params, requestId }) {
  // Strictly admin & super_admin + recent Google re-auth (Point #5: moderator cannot delete).
  const actor = await requireRole(request, CONTENT_DELETE_ROLES, { requireReauth: true })
  await enforceAdminRateLimit(actor.id, 'admin_danger')
  const scenarioId = SlugIdSchema.parse(params.id)

  const db = adminClient()
  const { data: existing, error: fetchErr } = await db
    .from('scenarios')
    .select('id, simulation_id, source, status, content')
    .eq('id', scenarioId)
    .maybeSingle()

  if (fetchErr) throw fetchErr
  if (!existing) {
    throw new HttpError(404, 'scenario_not_found', `Scenario "${scenarioId}" not found`)
  }

  const { error: delErr } = await db.from('scenarios').delete().eq('id', scenarioId)
  if (delErr) throw delErr

  await writeAdminAuditLog({
    actor,
    action: 'scenarios.delete',
    targetType: 'scenario',
    targetId: scenarioId,
    diff: {
      before: {
        simulation_id: existing.simulation_id,
        source: existing.source,
        status: existing.status,
        titleEn: existing.content?.en?.title ?? null,
      },
    },
    request,
    requestId,
  })

  return json(200, { ok: true, deletedId: scenarioId })
}
