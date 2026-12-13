import { HttpError, json, parseJsonBody } from '../http.js'
import { enforceAdminRateLimit } from '../rateLimit.js'
import { adminClient } from '../supabase.js'
import { writeAdminAuditLog } from './audit.js'
import { parseAdminEmails, requireRole, revokeUserSessions } from './auth.js'
import { AssignRoleSchema, UuidSchema } from './schemas.js'

export async function listRoles(request, { requestId }) {
  const actor = await requireRole(request, ['super_admin', 'admin'])
  await enforceAdminRateLimit(actor.id, 'admin_read')

  const db = adminClient()
  const { data: rows, error } = await db
    .from('admin_roles')
    .select('user_id, role, granted_by, created_at, updated_at')
    .order('created_at', { ascending: true })

  if (error) throw error

  const allowlist = parseAdminEmails(process.env.ADMIN_EMAILS)
  const items = await Promise.all(
    (rows ?? []).map(async (row) => {
      const [{ data: authData }, { data: profile }] = await Promise.all([
        db.auth.admin.getUserById(row.user_id),
        db.from('profiles').select('display_name, blocked_at').eq('id', row.user_id).maybeSingle(),
      ])
      const email = authData?.user?.email ?? null
      return {
        userId: row.user_id,
        email,
        displayName: profile?.display_name ?? null,
        role: row.role,
        grantedBy: row.granted_by,
        inAllowlist: Boolean(email && allowlist.has(email.toLowerCase())),
        blockedAt: profile?.blocked_at ?? null,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      }
    }),
  )

  await writeAdminAuditLog({
    actor,
    action: 'roles.list',
    targetType: 'admin_roles',
    diff: { count: items.length },
    request,
    requestId,
  })

  return json(200, { roles: items })
}

export async function assignRole(request, { params, requestId }) {
  // Strictly super_admin ONLY + recent Google re-authentication.
  const actor = await requireRole(request, ['super_admin'], { requireReauth: true })
  await enforceAdminRateLimit(actor.id, 'admin_danger')

  const targetUserId = UuidSchema.parse(params.userId)
  const body = AssignRoleSchema.parse(await parseJsonBody(request))

  const db = adminClient()
  const [{ data: authData, error: authErr }, { data: existing, error: existingErr }] = await Promise.all([
    db.auth.admin.getUserById(targetUserId),
    db.from('admin_roles').select('role').eq('user_id', targetUserId).maybeSingle(),
  ])

  if (authErr || !authData?.user) {
    throw new HttpError(404, 'user_not_found', 'Target user does not exist')
  }
  if (existingErr) throw existingErr

  // Prevent accidental demotion of the last remaining super_admin.
  if (existing?.role === 'super_admin' && body.role !== 'super_admin') {
    const { count, error: countErr } = await db
      .from('admin_roles')
      .select('user_id', { count: 'exact', head: true })
      .eq('role', 'super_admin')
    if (countErr) throw countErr
    if ((count ?? 0) <= 1) {
      throw new HttpError(409, 'last_super_admin', 'Cannot demote the last super_admin')
    }
  }

  const { data: saved, error: upsertErr } = await db
    .from('admin_roles')
    .upsert(
      {
        user_id: targetUserId,
        role: body.role,
        granted_by: actor.id,
      },
      { onConflict: 'user_id' },
    )
    .select('user_id, role, granted_by, updated_at')
    .single()

  if (upsertErr) throw upsertErr

  // Revoke all sessions of the target user so new privileges take effect on fresh login.
  await revokeUserSessions(targetUserId, { client: db })

  await writeAdminAuditLog({
    actor,
    action: 'roles.assign',
    targetType: 'admin_role',
    targetId: targetUserId,
    diff: {
      before: { role: existing?.role ?? 'user' },
      after: { role: saved.role },
    },
    request,
    requestId,
  })

  return json(200, {
    userId: saved.user_id,
    role: saved.role,
    grantedBy: saved.granted_by,
    updatedAt: saved.updated_at,
  })
}

export async function revokeRole(request, { params, requestId }) {
  // Strictly super_admin ONLY + recent Google re-authentication.
  const actor = await requireRole(request, ['super_admin'], { requireReauth: true })
  await enforceAdminRateLimit(actor.id, 'admin_danger')

  const targetUserId = UuidSchema.parse(params.userId)
  const db = adminClient()

  const { data: existing, error: existingErr } = await db
    .from('admin_roles')
    .select('role')
    .eq('user_id', targetUserId)
    .maybeSingle()

  if (existingErr) throw existingErr
  if (!existing) {
    throw new HttpError(404, 'role_not_found', 'User has no admin role to revoke')
  }

  if (existing.role === 'super_admin') {
    const { count, error: countErr } = await db
      .from('admin_roles')
      .select('user_id', { count: 'exact', head: true })
      .eq('role', 'super_admin')
    if (countErr) throw countErr
    if ((count ?? 0) <= 1) {
      throw new HttpError(409, 'last_super_admin', 'Cannot revoke the last super_admin')
    }
  }

  const { error: delErr } = await db.from('admin_roles').delete().eq('user_id', targetUserId)
  if (delErr) throw delErr

  // Immediately revoke all sessions so demoted admin loses access right away.
  await revokeUserSessions(targetUserId, { client: db })

  await writeAdminAuditLog({
    actor,
    action: 'roles.revoke',
    targetType: 'admin_role',
    targetId: targetUserId,
    diff: {
      before: { role: existing.role },
      after: { role: 'user' },
    },
    request,
    requestId,
  })

  return json(200, { ok: true, userId: targetUserId, revokedRole: existing.role })
}
