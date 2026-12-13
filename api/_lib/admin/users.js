import { HttpError, json, parseJsonBody } from '../http.js'
import { enforceAdminRateLimit } from '../rateLimit.js'
import { adminClient } from '../supabase.js'
import { writeAdminAuditLog } from './audit.js'
import { requireRole, revokeUserSessions } from './auth.js'
import { BlockUserSchema, parseQuery, UsersQuerySchema, UuidSchema } from './schemas.js'

const READ_ROLES = ['super_admin', 'admin']

/**
 * Fetches all Supabase Auth users (paginated safely up to 2000 accounts) as a Map by id.
 */
async function loadAuthUsersMap(db) {
  const usersById = new Map()
  let page = 1
  const perPage = 200

  while (page <= 10) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage })
    if (error) throw error
    const batch = data?.users ?? []
    for (const u of batch) {
      usersById.set(u.id, u)
    }
    if (batch.length < perPage) break
    page += 1
  }

  return usersById
}

export async function listUsers(request, { requestId }) {
  const actor = await requireRole(request, READ_ROLES)
  await enforceAdminRateLimit(actor.id, 'admin_read')
  const query = parseQuery(request, UsersQuerySchema)

  const db = adminClient()
  const [authUsersMap, profilesRes, rolesRes, attemptsRes] = await Promise.all([
    loadAuthUsersMap(db),
    db
      .from('profiles')
      .select('id, display_name, locale, blocked_at, blocked_reason, created_at, updated_at')
      .order('created_at', { ascending: false }),
    db.from('admin_roles').select('user_id, role'),
    db.from('attempts').select('user_id, simulation_id, score, max_score, completed_at').eq('source', 'live'),
  ])

  if (profilesRes.error) throw profilesRes.error
  if (rolesRes.error) throw rolesRes.error
  if (attemptsRes.error) throw attemptsRes.error

  const roleByUser = new Map((rolesRes.data ?? []).map((r) => [r.user_id, r.role]))

  // Aggregate live attempt stats per user.
  const statsByUser = new Map()
  for (const row of attemptsRes.data ?? []) {
    const cur = statsByUser.get(row.user_id) ?? {
      attemptsCount: 0,
      completedSimulations: new Set(),
      lastActivityAt: null,
    }
    cur.attemptsCount += 1
    cur.completedSimulations.add(row.simulation_id)
    if (!cur.lastActivityAt || row.completed_at > cur.lastActivityAt) {
      cur.lastActivityAt = row.completed_at
    }
    statsByUser.set(row.user_id, cur)
  }

  const qLower = query.q.toLowerCase()

  const merged = (profilesRes.data ?? [])
    .map((profile) => {
      const authUser = authUsersMap.get(profile.id)
      const email = authUser?.email ?? null
      const role = roleByUser.get(profile.id) ?? 'user'
      const stat = statsByUser.get(profile.id)
      return {
        id: profile.id,
        email,
        displayName: profile.display_name,
        locale: profile.locale,
        role,
        blockedAt: profile.blocked_at,
        blockedReason: profile.blocked_reason,
        createdAt: profile.created_at,
        lastSignInAt: authUser?.last_sign_in_at ?? null,
        attemptsCount: stat?.attemptsCount ?? 0,
        completedSimulationsCount: stat?.completedSimulations?.size ?? 0,
        lastActivityAt: stat?.lastActivityAt ?? null,
      }
    })
    .filter((u) => {
      if (query.status === 'blocked' && !u.blockedAt) return false
      if (query.status === 'active' && u.blockedAt) return false
      if (query.role !== 'all' && u.role !== query.role) return false
      if (qLower) {
        const hay = `${u.email ?? ''} ${u.displayName ?? ''} ${u.id}`.toLowerCase()
        if (!hay.includes(qLower)) return false
      }
      return true
    })

  const total = merged.length
  const start = (query.page - 1) * query.limit
  const items = merged.slice(start, start + query.limit)

  await writeAdminAuditLog({
    actor,
    action: 'users.list',
    targetType: 'users',
    diff: { page: query.page, limit: query.limit, status: query.status, role: query.role, hasQuery: Boolean(qLower) },
    request,
    requestId,
  })

  return json(200, {
    users: items,
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  })
}

export async function getUserDetail(request, { params, requestId }) {
  const actor = await requireRole(request, READ_ROLES)
  await enforceAdminRateLimit(actor.id, 'admin_read')
  const userId = UuidSchema.parse(params.id)

  const db = adminClient()
  const [authRes, profileRes, roleRes, attemptsRes, aiCallsRes] = await Promise.all([
    db.auth.admin.getUserById(userId),
    db
      .from('profiles')
      .select('id, display_name, locale, blocked_at, blocked_reason, blocked_by, progress_reset_at, created_at, updated_at')
      .eq('id', userId)
      .maybeSingle(),
    db.from('admin_roles').select('role, granted_by, created_at, updated_at').eq('user_id', userId).maybeSingle(),
    db
      .from('attempts')
      .select('id, simulation_id, score, max_score, locale, source, attempt_number, duration_ms, results, completed_at')
      .eq('user_id', userId)
      .order('completed_at', { ascending: false })
      .limit(100),
    db
      .from('ai_call_sessions')
      .select('id, persona_id, locale, status, score, created_at, completed_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(50),
  ])

  if (profileRes.error) throw profileRes.error
  if (!profileRes.data) {
    throw new HttpError(404, 'user_not_found', 'User profile not found')
  }
  if (roleRes.error) throw roleRes.error
  if (attemptsRes.error) throw attemptsRes.error
  if (aiCallsRes.error) throw aiCallsRes.error

  const authUser = authRes.data?.user ?? null

  await writeAdminAuditLog({
    actor,
    action: 'users.view',
    targetType: 'user',
    targetId: userId,
    diff: { attemptsCount: (attemptsRes.data ?? []).length },
    request,
    requestId,
  })

  return json(200, {
    user: {
      id: profileRes.data.id,
      email: authUser?.email ?? null,
      displayName: profileRes.data.display_name,
      locale: profileRes.data.locale,
      role: roleRes.data?.role ?? 'user',
      blockedAt: profileRes.data.blocked_at,
      blockedReason: profileRes.data.blocked_reason,
      blockedBy: profileRes.data.blocked_by,
      createdAt: profileRes.data.created_at,
      lastSignInAt: authUser?.last_sign_in_at ?? null,
    },
    attempts: (attemptsRes.data ?? []).map((a) => ({
      id: a.id,
      simulationId: a.simulation_id,
      score: a.score,
      maxScore: a.max_score,
      locale: a.locale,
      source: a.source,
      attemptNumber: a.attempt_number,
      durationMs: a.duration_ms,
      results: a.results,
      completedAt: a.completed_at,
    })),
    aiCalls: (aiCallsRes.data ?? []).map((c) => ({
      id: c.id,
      personaId: c.persona_id,
      locale: c.locale,
      status: c.status,
      score: c.score,
      createdAt: c.created_at,
      completedAt: c.completed_at,
    })),
  })
}

export async function blockUser(request, { params, requestId }) {
  const actor = await requireRole(request, READ_ROLES, { requireReauth: true })
  await enforceAdminRateLimit(actor.id, 'admin_danger')
  const targetUserId = UuidSchema.parse(params.id)
  const body = BlockUserSchema.parse(await parseJsonBody(request))

  if (targetUserId === actor.id) {
    throw new HttpError(400, 'cannot_block_self', 'You cannot block your own account')
  }

  const db = adminClient()
  const [{ data: profile, error: profErr }, { data: targetRoleRow, error: roleErr }] = await Promise.all([
    db.from('profiles').select('id, blocked_at').eq('id', targetUserId).maybeSingle(),
    db.from('admin_roles').select('role').eq('user_id', targetUserId).maybeSingle(),
  ])

  if (profErr) throw profErr
  if (roleErr) throw roleErr
  if (!profile) {
    throw new HttpError(404, 'user_not_found', 'User not found')
  }

  // Hierarchy guard: only super_admin may block an admin; nobody can block a super_admin.
  const targetRole = targetRoleRow?.role ?? 'user'
  if (targetRole === 'super_admin') {
    throw new HttpError(403, 'cannot_block_super_admin', 'Super admin accounts cannot be blocked directly')
  }
  if (targetRole === 'admin' && actor.role !== 'super_admin') {
    throw new HttpError(403, 'forbidden_hierarchy', 'Only super_admin can block another admin')
  }

  const nowIso = new Date().toISOString()

  const { error: updateErr } = await db
    .from('profiles')
    .update({
      blocked_at: nowIso,
      blocked_reason: body.reason,
      blocked_by: actor.id,
    })
    .eq('id', targetUserId)

  if (updateErr) throw updateErr

  // Ban in Supabase Auth + revoke all sessions/refresh tokens immediately.
  const { error: banErr } = await db.auth.admin.updateUserById(targetUserId, {
    ban_duration: '876000h',
  })
  if (banErr) {
    console.error('[api/admin/users] auth ban failed:', banErr)
    throw banErr
  }
  await revokeUserSessions(targetUserId, { client: db })

  await writeAdminAuditLog({
    actor,
    action: 'users.block',
    targetType: 'user',
    targetId: targetUserId,
    diff: { before: { blockedAt: profile.blocked_at }, after: { blockedAt: nowIso, reason: body.reason } },
    request,
    requestId,
  })

  return json(200, { ok: true, userId: targetUserId, blockedAt: nowIso, reason: body.reason })
}

export async function unblockUser(request, { params, requestId }) {
  const actor = await requireRole(request, READ_ROLES, { requireReauth: true })
  await enforceAdminRateLimit(actor.id, 'admin_danger')
  const targetUserId = UuidSchema.parse(params.id)

  const db = adminClient()
  const [{ data: profile, error: profErr }, { data: targetRoleRow, error: roleErr }] = await Promise.all([
    db.from('profiles').select('id, blocked_at, blocked_reason').eq('id', targetUserId).maybeSingle(),
    db.from('admin_roles').select('role').eq('user_id', targetUserId).maybeSingle(),
  ])

  if (profErr) throw profErr
  if (roleErr) throw roleErr
  if (!profile) {
    throw new HttpError(404, 'user_not_found', 'User not found')
  }

  const targetRole = targetRoleRow?.role ?? 'user'
  if (targetRole === 'super_admin' || (targetRole === 'admin' && actor.role !== 'super_admin')) {
    throw new HttpError(403, 'forbidden_hierarchy', 'Only super_admin can modify an admin account status')
  }

  const { error: updateErr } = await db
    .from('profiles')
    .update({
      blocked_at: null,
      blocked_reason: null,
      blocked_by: null,
    })
    .eq('id', targetUserId)

  if (updateErr) throw updateErr

  const { error: unbanErr } = await db.auth.admin.updateUserById(targetUserId, {
    ban_duration: 'none',
  })
  if (unbanErr) {
    console.error('[api/admin/users] auth unban failed:', unbanErr)
    throw unbanErr
  }

  await writeAdminAuditLog({
    actor,
    action: 'users.unblock',
    targetType: 'user',
    targetId: targetUserId,
    diff: {
      before: { blockedAt: profile.blocked_at, reason: profile.blocked_reason },
      after: { blockedAt: null },
    },
    request,
    requestId,
  })

  return json(200, { ok: true, userId: targetUserId, blockedAt: null })
}
