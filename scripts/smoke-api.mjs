import assert from 'node:assert/strict'
import { createClient } from '@supabase/supabase-js'

const baseUrl = (process.env.SMOKE_BASE_URL || process.argv[2] || '').replace(/\/+$/, '')
const supabaseUrl = process.env.SUPABASE_URL
const publishableKey = process.env.SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
const secretKey = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY

if (!baseUrl) {
  console.error('Usage: node --env-file=.env.local scripts/smoke-api.mjs <BASE_URL>')
  process.exit(1)
}
if (!supabaseUrl || !publishableKey || !secretKey) {
  console.error('Missing SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, or SUPABASE_SECRET_KEY')
  process.exit(1)
}

const admin = createClient(supabaseUrl, secretKey, {
  auth: { persistSession: false, autoRefreshToken: false },
})

const createdUserIds = []

async function createTempUser(label) {
  const email = `smoke-${label}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}@qorgau-smoke.local`
  const password = `Smoke!${Math.random().toString(36).slice(2, 12)}A1`

  const { data: created, error: createErr } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: `Smoke ${label}` },
  })
  assert.ifError(createErr)
  createdUserIds.push(created.user.id)

  const anonClient = createClient(supabaseUrl, publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const { data: signedIn, error: signErr } = await anonClient.auth.signInWithPassword({ email, password })
  assert.ifError(signErr)

  return {
    id: created.user.id,
    email,
    token: signedIn.session.access_token,
    client: createClient(supabaseUrl, publishableKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: `Bearer ${signedIn.session.access_token}` } },
    }),
  }
}

async function api(path, { method = 'GET', token, body } = {}) {
  const headers = { Accept: 'application/json' }
  if (token) headers.Authorization = `Bearer ${token}`
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  })
  const text = await res.text()
  let json
  try {
    json = text ? JSON.parse(text) : null
  } catch {
    json = text
  }
  return { status: res.status, json }
}

try {
  console.log(`Running smoke tests against ${baseUrl} ...`)

  // 1. Public health & catalog
  const health = await api('/api/health')
  assert.equal(health.status, 200, `Expected 200 on /api/health, got ${health.status}: ${JSON.stringify(health.json)}`)
  assert.equal(health.json.ok, true)
  assert.equal(health.json.simulations, 4)
  console.log('✓ GET /api/health')

  const sims = await api('/api/simulations')
  assert.equal(sims.status, 200)
  assert.equal(sims.json.simulations.length, 4)
  console.log('✓ GET /api/simulations')

  const phishingScenarios = await api('/api/scenarios?simulation=phishing&locale=kk')
  assert.equal(phishingScenarios.status, 200)
  assert.equal(phishingScenarios.json.scenarios.length, 3)
  assert.equal(phishingScenarios.json.scenarios[0].title, 'Картаңыз бұғатталды')
  console.log('✓ GET /api/scenarios?simulation=phishing&locale=kk (Kazakh)')

  const phishingRu = await api('/api/scenarios?simulation=phishing&locale=ru')
  assert.equal(phishingRu.status, 200)
  assert.equal(phishingRu.json.scenarios[0].title, 'Ваша карта заблокирована')
  console.log('✓ GET /api/scenarios?simulation=phishing&locale=ru (Russian)')

  // 2. Auth enforcement
  const unauthAttempt = await api('/api/attempts', { method: 'POST', body: {} })
  assert.equal(unauthAttempt.status, 401)
  console.log('✓ POST /api/attempts rejects missing JWT (401)')

  // 3. Create two disposable users
  const userA = await createTempUser('a')
  const userB = await createTempUser('b')

  // 4. Profile GET & PATCH
  const profGet = await api('/api/profile', { token: userA.token })
  assert.equal(profGet.status, 200)
  assert.equal(profGet.json.profile.locale, 'kk')
  const profPatch = await api('/api/profile', {
    method: 'PATCH',
    token: userA.token,
    body: { display_name: 'Aigerim KZ', locale: 'ru' },
  })
  assert.equal(profPatch.status, 200)
  assert.equal(profPatch.json.profile.displayName, 'Aigerim KZ')
  assert.equal(profPatch.json.profile.locale, 'ru')
  console.log('✓ GET & PATCH /api/profile')

  // 5. Server-side grading on POST /api/attempts (2 correct, 1 wrong -> 20/30)
  const answers = phishingScenarios.json.scenarios.map((sc, idx) => ({
    scenarioId: sc.id,
    optionIndex: idx === 0 ? sc.options.findIndex((o) => !o.isCorrect) : sc.options.findIndex((o) => o.isCorrect),
  }))
  const attemptRes = await api('/api/attempts', {
    method: 'POST',
    token: userA.token,
    body: { simulationId: 'phishing', locale: 'en', answers },
  })
  assert.equal(attemptRes.status, 201, `Expected 201, got ${attemptRes.status}: ${JSON.stringify(attemptRes.json)}`)
  assert.equal(attemptRes.json.score, 20)
  assert.equal(attemptRes.json.maxScore, 30)
  console.log('✓ POST /api/attempts server-graded 20/30')

  // 6. Progress GET & guest import (must not overwrite existing phishing score)
  const importRes = await api('/api/progress/import', {
    method: 'POST',
    token: userA.token,
    body: {
      entries: {
        phishing: { score: 30, maxScore: 30 },
        'fake-website': { score: 10, maxScore: 30 },
      },
    },
  })
  assert.equal(importRes.status, 200)
  assert.equal(importRes.json.importedCount, 1)
  assert.equal(importRes.json.progress.phishing.score, 20) // kept server-graded score
  assert.equal(importRes.json.progress['fake-website'].score, 10)
  console.log('✓ POST /api/progress/import preserves existing cloud progress')

  // 7. RLS security checks
  // 7a. Direct client INSERT into attempts must fail
  const { error: forgeErr } = await userA.client.from('attempts').insert({
    user_id: userA.id,
    simulation_id: 'scam-call',
    score: 30,
    max_score: 30,
    results: [],
  })
  assert.ok(forgeErr, 'RLS violation: direct client insert into attempts must be rejected')
  console.log('✓ RLS blocks direct client INSERT into attempts')

  // 7b. User B must not see User A's attempts
  const { data: leakedRows, error: readErr } = await userB.client
    .from('attempts')
    .select('id')
    .eq('user_id', userA.id)
  assert.ifError(readErr)
  assert.equal(leakedRows.length, 0, 'RLS violation: User B read User A attempts')
  console.log('✓ RLS isolates attempts between users')

  // 8. Reset progress preserves attempt rows in DB while zeroing progress view
  const resetRes = await api('/api/progress', { method: 'DELETE', token: userA.token })
  assert.equal(resetRes.status, 200)
  const afterReset = await api('/api/progress', { token: userA.token })
  assert.equal(afterReset.status, 200)
  assert.equal(afterReset.json.completedCount, 0)
  assert.equal(afterReset.json.totalScore, 0)

  const { data: historyRows } = await admin.from('attempts').select('id').eq('user_id', userA.id)
  assert.ok(historyRows.length >= 2, 'Reset must preserve attempt history')
  console.log('✓ DELETE /api/progress resets view while preserving attempt history')

  console.log('\nALL SMOKE & RLS CHECKS PASSED!')
} finally {
  for (const id of createdUserIds) {
    await admin.auth.admin.deleteUser(id).catch(() => {})
  }
}
