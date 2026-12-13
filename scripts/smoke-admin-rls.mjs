import assert from 'node:assert/strict'
import { createClient } from '@supabase/supabase-js'

const supabaseUrl = process.env.SUPABASE_URL
const publishableKey = process.env.SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
const secretKey = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY

if (!supabaseUrl || !publishableKey || !secretKey) {
  console.error('Missing SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, or SUPABASE_SECRET_KEY')
  process.exit(1)
}

const service = createClient(supabaseUrl, secretKey, {
  auth: { persistSession: false, autoRefreshToken: false },
})
const anon = createClient(supabaseUrl, publishableKey, {
  auth: { persistSession: false, autoRefreshToken: false },
})

const createdUserIds = []
const createdScenarioIds = []

const SMOKE_EMAIL_DOMAIN = '@qorgau-rls-smoke.local'

async function cleanupStaleSmokeData() {
  const { data: staleScenarios } = await service.from('scenarios').select('id').like('id', 'rls-draft-%')
  for (const row of staleScenarios ?? []) {
    try {
      await service.from('scenarios').delete().eq('id', row.id)
    } catch {
      // ignore cleanup error
    }
  }

  let page = 1
  while (page <= 10) {
    const { data, error } = await service.auth.admin.listUsers({ page, perPage: 200 })
    if (error || !data?.users?.length) break
    for (const u of data.users) {
      if (u.email?.endsWith(SMOKE_EMAIL_DOMAIN)) {
        try {
          await service.auth.admin.deleteUser(u.id)
        } catch {
          // ignore cleanup error
        }
      }
    }
    if (data.users.length < 200) break
    page += 1
  }
}

async function createTempUser(label, role = null) {
  const email = `rls-admin-${label}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}${SMOKE_EMAIL_DOMAIN}`
  const password = `RlsSmoke!${Math.random().toString(36).slice(2, 10)}A1`

  const { data: created, error: createErr } = await service.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: `RLS ${label}` },
  })
  assert.ifError(createErr)
  createdUserIds.push(created.user.id)

  if (role) {
    const { error: roleErr } = await service.from('admin_roles').insert({
      user_id: created.user.id,
      role,
    })
    assert.ifError(roleErr)
  }

  const { data: signed, error: signErr } = await anon.auth.signInWithPassword({ email, password })
  assert.ifError(signErr)

  return {
    id: created.user.id,
    email,
    token: signed.session.access_token,
    client: createClient(supabaseUrl, publishableKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: `Bearer ${signed.session.access_token}` } },
    }),
  }
}

if (process.argv.includes('--cleanup')) {
  await cleanupStaleSmokeData()
  console.log('✓ Cleaned up stale RLS smoke users and draft scenarios')
  process.exit(0)
}

try {
  console.log('Running Admin RLS, RBAC & Immutability smoke tests against Supabase...')

  const userA = await createTempUser('user-a')
  const userB = await createTempUser('user-b')
  const moderator = await createTempUser('mod', 'moderator')
  const adminUser = await createTempUser('adm', 'admin')

  // Seed a draft scenario to test content visibility across roles.
  const draftScenarioId = `rls-draft-${Date.now()}`
  const { error: scenErr } = await service.from('scenarios').insert({
    id: draftScenarioId,
    simulation_id: 'phishing',
    source: 'ai_generated',
    status: 'draft',
    sort_order: 999,
    content: {
      en: {
        id: draftScenarioId,
        type: 'phishing',
        title: 'RLS Draft Test',
        sender: 'Test',
        channel: 'sms',
        message: 'Test',
        linkText: 'example.com',
        options: [
          { text: 'A', isCorrect: true, explanation: 'ok' },
          { text: 'B', isCorrect: false, explanation: 'no' },
        ],
        tips: ['tip'],
      },
    },
  })
  assert.ifError(scenErr)
  createdScenarioIds.push(draftScenarioId)

  // Seed one attempt for userA
  const { error: attErr } = await service.from('attempts').insert({
    user_id: userA.id,
    simulation_id: 'phishing',
    score: 20,
    max_score: 30,
    locale: 'kk',
    source: 'live',
    results: [],
  })
  assert.ifError(attErr)

  // 1. Privilege escalation on admin_roles blocked for regular user & moderator & admin via PostgREST
  for (const [label, actor] of [
    ['user', userA],
    ['moderator', moderator],
    ['admin', adminUser],
  ]) {
    const { error } = await actor.client.from('admin_roles').insert({
      user_id: userB.id,
      role: 'super_admin',
    })
    assert.ok(error, `RLS violation: ${label} was able to insert into admin_roles!`)
  }
  console.log('✓ Direct client INSERT into admin_roles blocked for user, moderator, and admin')

  // 2. Privilege escalation on profiles.blocked_at / session_revoked_after blocked by trigger
  const { error: escErr } = await userA.client
    .from('profiles')
    .update({ blocked_at: new Date().toISOString(), blocked_reason: 'self' })
    .eq('id', userA.id)
  assert.equal(escErr?.code, '42501', `Expected 42501 when user edits blocked_at, got ${escErr?.code}`)
  const { error: revEscErr } = await userA.client
    .from('profiles')
    .update({ session_revoked_after: new Date(0).toISOString() })
    .eq('id', userA.id)
  assert.equal(revEscErr?.code, '42501', `Expected 42501 when user edits session_revoked_after, got ${revEscErr?.code}`)
  console.log('✓ profiles_protect_admin_fields trigger blocks client modification of blocked_* and session_revoked_after')

  // 3. Cross-user & moderator isolation on sensitive tables
  const { data: userBSeesA } = await userB.client.from('attempts').select('id').eq('user_id', userA.id)
  assert.equal(userBSeesA.length, 0, 'User B must not see User A attempts')

  const { data: modSeesA } = await moderator.client.from('attempts').select('id').eq('user_id', userA.id)
  assert.equal(modSeesA.length, 0, 'Moderator must not read other users attempts directly')

  const { data: modSeesAudit } = await moderator.client.from('admin_audit_log').select('id').limit(1)
  assert.equal(modSeesAudit.length, 0, 'Moderator must not read admin_audit_log')

  const { data: adminSeesA, error: adminReadErr } = await adminUser.client
    .from('attempts')
    .select('id')
    .eq('user_id', userA.id)
  assert.ifError(adminReadErr)
  assert.ok(adminSeesA.length >= 1, 'Admin RLS via is_admin() should allow reading userA attempts')
  console.log('✓ RLS isolates attempts & audit_log from user/moderator while permitting admin via is_admin()')

  // 4. Draft scenario visibility: hidden from anon/user, visible to moderator/admin
  const { data: userDraft } = await userA.client.from('scenarios').select('id').eq('id', draftScenarioId)
  assert.equal(userDraft.length, 0, 'Regular user must not see draft scenarios')
  const { data: modDraft } = await moderator.client.from('scenarios').select('id').eq('id', draftScenarioId)
  assert.equal(modDraft.length, 1, 'Moderator must see draft scenarios via is_content_editor()')
  console.log('✓ Draft scenarios hidden from users and visible to moderator/admin')

  // 5. All stats RPCs, admin_role_of, revoke_user_sessions & analytics views blocked (42501) for anon, user, AND admin JWT!
  const restrictedRpcs = [
    ['admin_role_of', { target_user_id: userA.id }],
    ['revoke_user_sessions', { target_user_id: userA.id }],
    ['admin_stats_funnel', { p_from: null, p_to: null, p_locale: null }],
    ['admin_stats_scores', { p_from: null, p_to: null, p_locale: null, p_simulation_id: null }],
    ['admin_stats_scenario_errors', { p_from: null, p_to: null, p_locale: null, p_simulation_id: null }],
    ['admin_stats_missed_signs', { p_from: null, p_to: null, p_locale: null }],
    ['admin_stats_ai_calls', { p_from: null, p_to: null, p_locale: null }],
    ['admin_stats_scanner', { p_from: null, p_to: null, p_locale: null }],
    ['admin_stats_skill_retention', { p_from: null, p_to: null, p_locale: null, p_simulation_id: null }],
  ]
  for (const [label, client] of [
    ['anon', anon],
    ['user', userA.client],
    ['admin_jwt', adminUser.client],
  ]) {
    for (const [fn, args] of restrictedRpcs) {
      const { error } = await client.rpc(fn, args)
      assert.equal(error?.code, '42501', `${label} must get 42501 on rpc(${fn}), got ${error?.code}`)
    }
    for (const viewName of ['v_admin_live_attempts', 'v_admin_user_activity']) {
      const { error } = await client.from(viewName).select('*').limit(1)
      assert.equal(error?.code, '42501', `${label} must get 42501 on view ${viewName}, got ${error?.code}`)
    }
  }
  console.log('✓ All 9 restricted RPCs and 2 analytics views return 42501 for anon, user, and admin JWT (service_role only)')

  // 6. admin_audit_log append-only immutability (including service_role UPDATE/DELETE rejection)
  const { error: clientInsertAudit } = await adminUser.client.from('admin_audit_log').insert({
    actor_id: adminUser.id,
    actor_role: 'admin',
    action: 'forged',
    target_type: 'test',
  })
  assert.ok(clientInsertAudit, 'Direct client INSERT into admin_audit_log must be denied')

  const { error: srvDelAudit } = await service.from('admin_audit_log').delete().eq('id', -1)
  assert.equal(srvDelAudit?.code, '42501', 'service_role DELETE on admin_audit_log must return 42501')

  const { error: srvUpdAudit } = await service.from('admin_audit_log').update({ action: 'tampered' }).eq('id', -1)
  assert.equal(srvUpdAudit?.code, '42501', 'service_role UPDATE on admin_audit_log must return 42501')
  console.log('✓ admin_audit_log is strictly append-only (client INSERT and service_role UPDATE/DELETE denied with 42501)')

  // 7. Blocked user loses profile update privilege & revoke_user_sessions sets session_revoked_after
  const { error: blkErr } = await service
    .from('profiles')
    .update({ blocked_at: new Date().toISOString(), blocked_reason: 'smoke test' })
    .eq('id', userB.id)
  assert.ifError(blkErr)

  const { data: blockedUpd } = await userB.client
    .from('profiles')
    .update({ display_name: 'Should Fail' })
    .eq('id', userB.id)
    .select('id')
  assert.equal((blockedUpd ?? []).length, 0, 'Blocked user must not be able to update own profile via RLS')

  const { error: revErr } = await service.rpc('revoke_user_sessions', { target_user_id: userB.id })
  assert.ifError(revErr)
  const { data: revProf } = await service.from('profiles').select('session_revoked_after').eq('id', userB.id).single()
  assert.ok(revProf?.session_revoked_after, 'revoke_user_sessions must populate profiles.session_revoked_after')
  console.log('✓ Blocked user RLS lock & revoke_user_sessions verified')

  console.log('\nALL ADMIN RLS, RBAC & IMMUTABILITY SMOKE CHECKS PASSED!')
} finally {
  for (const id of createdScenarioIds) {
    try {
      await service.from('scenarios').delete().eq('id', id)
    } catch {
      // ignore cleanup error
    }
  }
  for (const id of createdUserIds) {
    try {
      await service.auth.admin.deleteUser(id)
    } catch {
      // ignore cleanup error
    }
  }
}
