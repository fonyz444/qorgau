import assert from 'node:assert/strict'
import { createClient } from '@supabase/supabase-js'

const SEED_DOMAIN = '@qorgau-analytics-seed.local'
const mode = process.argv[2] || '--verify'

const supabaseUrl = process.env.SUPABASE_URL
const publishableKey = process.env.SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
const secretKey = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY

if (!supabaseUrl || !publishableKey || !secretKey) {
  console.error('Missing SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, or SUPABASE_SECRET_KEY')
  process.exit(1)
}

const admin = createClient(supabaseUrl, secretKey, {
  auth: { persistSession: false, autoRefreshToken: false },
})

async function cleanupSeedUsers() {
  let removed = 0
  let page = 1
  while (page <= 10) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 })
    if (error) throw error
    const batch = data?.users ?? []
    const targets = batch.filter((u) => typeof u.email === 'string' && u.email.endsWith(SEED_DOMAIN))
    for (const u of targets) {
      const { error: delErr } = await admin.auth.admin.deleteUser(u.id)
      if (delErr) throw delErr
      removed += 1
    }
    if (batch.length < 200) break
    page += 1
  }
  return removed
}

async function createSeedUser(tag, locale) {
  const email = `seed-${tag}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}${SEED_DOMAIN}`
  const password = `SeedPass!${Math.random().toString(36).slice(2, 10)}9`

  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: `Analytics Seed ${tag}`, analytics_seed: true },
  })
  assert.ifError(error)

  const { error: profErr } = await admin.from('profiles').update({ locale }).eq('id', data.user.id)
  assert.ifError(profErr)

  return { id: data.user.id, email, password, locale }
}

function makePhishingResults(score) {
  // Correct options in bundled scenarios.json:
  // phishing-kaspi-blocked-card -> optionIndex 2
  // phishing-kazpost-customs-fee -> optionIndex 1
  // phishing-egov-social-payment -> optionIndex 0
  if (score === 10) {
    return [
      { scenarioId: 'phishing-kaspi-blocked-card', points: 0, answer: { scenarioId: 'phishing-kaspi-blocked-card', optionIndex: 0 } },
      { scenarioId: 'phishing-kazpost-customs-fee', points: 0, answer: { scenarioId: 'phishing-kazpost-customs-fee', optionIndex: 2 } },
      { scenarioId: 'phishing-egov-social-payment', points: 10, answer: { scenarioId: 'phishing-egov-social-payment', optionIndex: 0 } },
    ]
  }
  if (score === 20) {
    return [
      { scenarioId: 'phishing-kaspi-blocked-card', points: 0, answer: { scenarioId: 'phishing-kaspi-blocked-card', optionIndex: 0 } },
      { scenarioId: 'phishing-kazpost-customs-fee', points: 10, answer: { scenarioId: 'phishing-kazpost-customs-fee', optionIndex: 1 } },
      { scenarioId: 'phishing-egov-social-payment', points: 10, answer: { scenarioId: 'phishing-egov-social-payment', optionIndex: 0 } },
    ]
  }
  return [
    { scenarioId: 'phishing-kaspi-blocked-card', points: 10, answer: { scenarioId: 'phishing-kaspi-blocked-card', optionIndex: 2 } },
    { scenarioId: 'phishing-kazpost-customs-fee', points: 10, answer: { scenarioId: 'phishing-kazpost-customs-fee', optionIndex: 1 } },
    { scenarioId: 'phishing-egov-social-payment', points: 10, answer: { scenarioId: 'phishing-egov-social-payment', optionIndex: 0 } },
  ]
}

function makeFakeWebsiteResultsKk() {
  // On fake-website-halyk-login suspicious elements are: address-url, address-https, notice-urgent, field-card.
  // User flags address-https & notice-urgent, MISSING address-url (domain) and field-card (cvv).
  return [
    {
      scenarioId: 'fake-website-halyk-login',
      points: 0,
      answer: { scenarioId: 'fake-website-halyk-login', flaggedIds: ['address-https', 'notice-urgent'] },
    },
    {
      scenarioId: 'fake-website-egov-benefit',
      points: 0,
      answer: { scenarioId: 'fake-website-egov-benefit', flaggedIds: ['text-spelling', 'notice-countdown'] },
    },
    {
      scenarioId: 'fake-website-kaspi-prize',
      points: 10,
      answer: {
        scenarioId: 'fake-website-kaspi-prize',
        flaggedIds: ['address-url', 'address-https', 'text-prize', 'notice-urgent', 'field-card', 'button-claim'],
      },
    },
  ]
}

function makeScamCallResultsPerfect() {
  return [
    { scenarioId: 'scam-call-halyk-safe-account', points: 10, answer: { scenarioId: 'scam-call-halyk-safe-account', replyPath: [1] } },
    { scenarioId: 'scam-call-beeline-sim-renewal', points: 10, answer: { scenarioId: 'scam-call-beeline-sim-renewal', replyPath: [0] } },
    { scenarioId: 'scam-call-kazpost-courier', points: 10, answer: { scenarioId: 'scam-call-kazpost-courier', replyPath: [0] } },
  ]
}

async function seedDataset() {
  const runStartIso = new Date(Date.now() - 2000).toISOString()
  const users = []

  // Group A: 6 users (kk) — 5 phishing attempts (10, 20, 20, 20, 30) + 1 fake-website (10) + 1 scam-call (30) = 42 attempts
  for (let i = 1; i <= 6; i += 1) {
    users.push(await createSeedUser(`kk-${i}`, 'kk'))
  }
  // Group B: 4 users (ru) — 2 phishing (20, 20) + 1 fake-website (10) = 12 attempts
  for (let i = 1; i <= 4; i += 1) {
    users.push(await createSeedUser(`ru-${i}`, 'ru'))
  }
  // Group C: 2 users (en) — U11 has 6 phishing attempts (tests unique_users=1 < 5 suppression!), U12 has 0 attempts
  users.push(await createSeedUser('en-1', 'en'))
  users.push(await createSeedUser('en-2', 'en'))

  const attemptRows = []
  const nowMs = Date.now()

  // Group A (indices 0..5): 6 * 7 = 42 attempts
  const kkPhishingScores = [10, 20, 20, 20, 30]
  for (let uIdx = 0; uIdx < 6; uIdx += 1) {
    const u = users[uIdx]
    for (let step = 0; step < kkPhishingScores.length; step += 1) {
      const score = kkPhishingScores[step]
      attemptRows.push({
        user_id: u.id,
        simulation_id: 'phishing',
        score,
        max_score: 30,
        locale: 'kk',
        source: 'live',
        duration_ms: 45000,
        results: makePhishingResults(score),
        completed_at: new Date(nowMs + step * 1000).toISOString(),
      })
    }
    attemptRows.push({
      user_id: u.id,
      simulation_id: 'fake-website',
      score: 10,
      max_score: 30,
      locale: 'kk',
      source: 'live',
      duration_ms: 60000,
      results: makeFakeWebsiteResultsKk(),
      completed_at: new Date(nowMs + 6000).toISOString(),
    })
    attemptRows.push({
      user_id: u.id,
      simulation_id: 'scam-call',
      score: 30,
      max_score: 30,
      locale: 'kk',
      source: 'live',
      duration_ms: 50000,
      results: makeScamCallResultsPerfect(),
      completed_at: new Date(nowMs + 7000).toISOString(),
    })
  }

  // Group B (indices 6..9): 4 * 3 = 12 attempts
  for (let uIdx = 6; uIdx < 10; uIdx += 1) {
    const u = users[uIdx]
    for (let step = 0; step < 2; step += 1) {
      attemptRows.push({
        user_id: u.id,
        simulation_id: 'phishing',
        score: 20,
        max_score: 30,
        locale: 'ru',
        source: 'live',
        duration_ms: 40000,
        results: makePhishingResults(20),
        completed_at: new Date(nowMs + step * 1000).toISOString(),
      })
    }
    attemptRows.push({
      user_id: u.id,
      simulation_id: 'fake-website',
      score: 10,
      max_score: 30,
      locale: 'ru',
      source: 'live',
      duration_ms: 55000,
      results: makeFakeWebsiteResultsKk(),
      completed_at: new Date(nowMs + 3000).toISOString(),
    })
  }

  // Group C (index 10): 1 single user with 6 attempts in locale 'en' (must STILL be suppressed since unique_users = 1 < 5!)
  for (let step = 0; step < 6; step += 1) {
    attemptRows.push({
      user_id: users[10].id,
      simulation_id: 'phishing',
      score: 30,
      max_score: 30,
      locale: 'en',
      source: 'live',
      duration_ms: 35000,
      results: makePhishingResults(30),
      completed_at: new Date(nowMs + step * 1000).toISOString(),
    })
  }

  // Insert sequentially per batch so BEFORE INSERT attempt_number trigger increments cleanly 1..N.
  for (const row of attemptRows) {
    const { error } = await admin.from('attempts').insert(row)
    assert.ifError(error)
  }

  // Seed 12 completed AI calls (6 bank-security scammed on turn 2 via SMS code, 6 telecom-sim safe score 30)
  const aiCallRows = []
  for (let uIdx = 0; uIdx < 6; uIdx += 1) {
    const u = users[uIdx]
    aiCallRows.push({
      user_id: u.id,
      persona_id: 'bank-security',
      locale: 'kk',
      status: 'scammed',
      score: 0,
      turns: [
        { id: 't0', role: 'caller', text: 'Hello' },
        { id: 't1', role: 'user', text: 'What happened?', assessment: { isSafe: true, tactic: 'question' } },
        { id: 't2', role: 'caller', text: 'Read me the SMS code' },
        { id: 't3', role: 'user', text: 'My sms code is 482910', assessment: { isSafe: false, tactic: 'sms_code' } },
      ],
      debrief: { score: 0, summary: 'Shared SMS code', strengths: [], mistakes: ['Shared SMS OTP code'], tips: ['a', 'b', 'c'] },
      completed_at: new Date(nowMs + 8000).toISOString(),
    })
    aiCallRows.push({
      user_id: u.id,
      persona_id: 'telecom-sim',
      locale: 'kk',
      status: 'safe',
      score: 30,
      turns: [
        { id: 't0', role: 'caller', text: 'SIM expires' },
        { id: 't1', role: 'user', text: '[User hung up]', assessment: { isSafe: true, tactic: 'hang_up' } },
      ],
      debrief: { score: 30, summary: 'Hung up safely', strengths: ['Hung up'], mistakes: [], tips: ['a', 'b', 'c'] },
      completed_at: new Date(nowMs + 9000).toISOString(),
    })
  }
  const { error: aiErr } = await admin.from('ai_call_sessions').insert(aiCallRows)
  assert.ifError(aiErr)

  // Seed 12 scam_checks (6 scam risk 90 Kaspi, 6 safe risk 10)
  const checkRows = []
  for (let uIdx = 0; uIdx < 6; uIdx += 1) {
    const u = users[uIdx]
    checkRows.push({
      user_id: u.id,
      locale: 'kk',
      input_text: 'Kaspi card blocked verify now',
      verdict: 'scam',
      risk_score: 90,
      analysis: {
        verdict: 'scam',
        riskScore: 90,
        headline: 'Fake Kaspi SMS',
        impersonatedEntity: 'Kaspi Bank',
        redFlags: [{ label: 'Fake bank domain', quote: 'verify', explanation: 'Fake' }],
        safeActions: ['Ignore', 'Report'],
      },
    })
    checkRows.push({
      user_id: u.id,
      locale: 'kk',
      input_text: 'Meeting at 15:00 tomorrow',
      verdict: 'safe',
      risk_score: 10,
      analysis: {
        verdict: 'safe',
        riskScore: 10,
        headline: 'Normal message',
        impersonatedEntity: null,
        redFlags: [],
        safeActions: ['No action needed', 'Stay alert'],
      },
    })
  }
  const { error: checkErr } = await admin.from('scam_checks').insert(checkRows)
  assert.ifError(checkErr)

  return { users, attemptCount: attemptRows.length, runStartIso }
}

async function verifyAuthenticatedRoleBlocked(seedUser) {
  const anonClient = createClient(supabaseUrl, publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const { data: signed, error: signErr } = await anonClient.auth.signInWithPassword({
    email: seedUser.email,
    password: seedUser.password,
  })
  assert.ifError(signErr)

  const authClient = createClient(supabaseUrl, publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${signed.session.access_token}` } },
  })

  const rpcs = [
    ['admin_stats_funnel', { p_from: null, p_to: null, p_locale: null }],
    ['admin_stats_scores', { p_from: null, p_to: null, p_locale: null, p_simulation_id: null }],
    ['admin_stats_scenario_errors', { p_from: null, p_to: null, p_locale: null, p_simulation_id: null }],
    ['admin_stats_missed_signs', { p_from: null, p_to: null, p_locale: null }],
    ['admin_stats_ai_calls', { p_from: null, p_to: null, p_locale: null }],
    ['admin_stats_scanner', { p_from: null, p_to: null, p_locale: null }],
    ['admin_stats_skill_retention', { p_from: null, p_to: null, p_locale: null, p_simulation_id: null }],
    ['admin_role_of', { target_user_id: seedUser.id }],
    ['revoke_user_sessions', { target_user_id: seedUser.id }],
  ]

  for (const [fn, params] of rpcs) {
    const { error } = await authClient.rpc(fn, params)
    assert.equal(error?.code, '42501', `Expected 42501 for authenticated.rpc(${fn}), got ${error?.code}: ${error?.message}`)
  }

  for (const viewName of ['v_admin_live_attempts', 'v_admin_user_activity']) {
    const { error } = await authClient.from(viewName).select('*').limit(1)
    assert.equal(error?.code, '42501', `Expected 42501 for authenticated.from(${viewName}), got ${error?.code}: ${error?.message}`)
  }
  console.log('✓ authenticated JWT gets 42501 on all 7 admin_stats_* RPCs, admin_role_of, revoke_user_sessions, and both analytics views')
}

async function verifyExpectedMetrics(runStartIso) {
  // 1. Funnel across all 12 seeded users
  const { data: funnel, error: fErr } = await admin.rpc('admin_stats_funnel', {
    p_from: runStartIso,
    p_to: null,
    p_locale: null,
  })
  assert.ifError(fErr)
  assert.equal(funnel.suppressed, false)
  assert.equal(funnel.sampleSize, 12)
  const stageMap = Object.fromEntries(funnel.stages.map((s) => [s.stage, s]))
  assert.equal(stageMap.registered.n, 12)
  assert.equal(stageMap.first_simulation.n, 11)
  assert.equal(stageMap.completed_3_plus.n, 11)
  assert.equal(stageMap.completed_all.n, 6)
  assert.equal(stageMap.completed_all.rate, 50)
  console.log('✓ admin_stats_funnel matches exact expected numbers (12 -> 11 -> 11 -> 6 / 50%)')

  // 2. k-anonymity by UNIQUE user_id (NOT attempt count): locale='en' has 6 attempts by 1 single user -> MUST suppress!
  const { data: enScores, error: enErr } = await admin.rpc('admin_stats_scores', {
    p_from: runStartIso,
    p_to: null,
    p_locale: 'en',
    p_simulation_id: null,
  })
  assert.ifError(enErr)
  assert.equal(enScores.suppressed, true)
  const enPhishing = enScores.byType.find((r) => r.type === 'phishing')
  assert.equal(enPhishing.suppressed, true, '6 attempts by 1 unique user MUST be suppressed (k >= 5 by user_id)')
  assert.equal(enPhishing.n, null)
  assert.equal(enPhishing.avgScore, null)
  console.log('✓ k >= 5 enforced strictly by unique user_id (6 attempts by 1 user suppressed)')

  // 3. Average scores for locale='kk' (6 unique users)
  const { data: kkScores, error: sErr } = await admin.rpc('admin_stats_scores', {
    p_from: runStartIso,
    p_to: null,
    p_locale: 'kk',
    p_simulation_id: null,
  })
  assert.ifError(sErr)
  const byType = Object.fromEntries(kkScores.byType.map((r) => [r.type, r]))
  assert.equal(byType.phishing.avgScore, 20)
  assert.equal(byType.phishing.n, 30)
  assert.equal(byType.phishing.uniqueUsers, 6)
  assert.equal(byType['fake-website'].avgScore, 10)
  assert.equal(byType['scam-call'].avgScore, 30)
  assert.equal(byType['ai-call'].avgScore, 15)
  console.log('✓ admin_stats_scores matches exact expected averages (phishing=20, fake-website=10, scam-call=30, ai-call=15)')

  // 4. Top failed scenarios
  const { data: errs, error: eErr } = await admin.rpc('admin_stats_scenario_errors', {
    p_from: runStartIso,
    p_to: null,
    p_locale: 'kk',
    p_simulation_id: null,
  })
  assert.ifError(eErr)
  const kaspi = errs.topFailed.find((x) => x.scenarioId === 'phishing-kaspi-blocked-card')
  assert.ok(kaspi && !kaspi.suppressed)
  assert.equal(kaspi.errorRate, 80) // 24 wrong / 30 total
  assert.equal(kaspi.uniqueUsers, 6)
  console.log('✓ admin_stats_scenario_errors matches exact errorRate=80% on phishing-kaspi-blocked-card')

  // 5. Missed signs on fake-website (domain & cvv missed by all 6 users)
  const { data: signs, error: mErr } = await admin.rpc('admin_stats_missed_signs', {
    p_from: runStartIso,
    p_to: null,
    p_locale: 'kk',
  })
  assert.ifError(mErr)
  const signMap = Object.fromEntries(signs.signs.map((s) => [s.sign, s]))
  assert.equal(signMap.domain.suppressed, false)
  assert.equal(signMap.domain.uniqueUsers, 6)
  assert.equal(signMap.cvv.suppressed, false)
  assert.equal(signMap.cvv.uniqueUsers, 6)
  assert.equal(signMap.https.suppressed, true)
  console.log('✓ admin_stats_missed_signs matches exact missed signs (domain=6 users, cvv=6 users)')

  // 6. Skill dynamics: 1st attempt vs 5th attempt (10 -> 30, delta = +20)
  const { data: skill, error: skErr } = await admin.rpc('admin_stats_skill_retention', {
    p_from: runStartIso,
    p_to: null,
    p_locale: 'kk',
    p_simulation_id: 'phishing',
  })
  assert.ifError(skErr)
  assert.equal(skill.firstVsFifth.suppressed, false)
  assert.equal(skill.firstVsFifth.uniqueUsers, 6)
  assert.equal(skill.firstVsFifth.firstAvg, 10)
  assert.equal(skill.firstVsFifth.fifthAvg, 30)
  assert.equal(skill.firstVsFifth.delta, 20)
  console.log('✓ admin_stats_skill_retention matches exact 1st vs 5th attempt (10 -> 30, delta=+20)')

  // 7. AI Calls analytics
  const { data: aiStats, error: aiErr } = await admin.rpc('admin_stats_ai_calls', {
    p_from: runStartIso,
    p_to: null,
    p_locale: 'kk',
  })
  assert.ifError(aiErr)
  const bankPersona = aiStats.byPersona.find((p) => p.personaId === 'bank-security')
  const telPersona = aiStats.byPersona.find((p) => p.personaId === 'telecom-sim')
  assert.equal(bankPersona.failRate, 100)
  assert.equal(telPersona.safeRate, 100)
  const turn2 = aiStats.bySurrenderTurn.find((t) => t.turn === 2)
  assert.equal(turn2.n, 6)
  const smsLeak = aiStats.byLeakType.find((l) => l.leakType === 'sms_code')
  assert.equal(smsLeak.n, 6)
  console.log('✓ admin_stats_ai_calls matches exact persona failRate, surrender turn=2, leak=sms_code')

  // 8. Scanner analytics
  const { data: scanStats, error: scErr } = await admin.rpc('admin_stats_scanner', {
    p_from: runStartIso,
    p_to: null,
    p_locale: 'kk',
  })
  assert.ifError(scErr)
  assert.equal(scanStats.totalChecks, 12)
  assert.equal(scanStats.sampleSize, 6)
  const highBucket = scanStats.riskDistribution.find((b) => b.bucket === '81-100')
  assert.equal(highBucket.n, 6)
  const bankThreat = scanStats.topThreatTypes.find((t) => t.threatType === 'bank_impersonation')
  assert.equal(bankThreat.n, 6)
  console.log('✓ admin_stats_scanner matches exact riskDistribution & topThreatTypes')
}

if (mode === '--cleanup') {
  const n = await cleanupSeedUsers()
  console.log(`Cleaned up ${n} seeded analytics users.`)
  process.exit(0)
}

if (mode === '--seed') {
  const { users, attemptCount } = await seedDataset()
  console.log(`Seeded ${users.length} users and ${attemptCount} live attempts (+ 12 AI calls + 12 scam checks). Run with --cleanup to remove.`)
  process.exit(0)
}

// Default: --verify (seed -> test authenticated 42501 -> test exact RPC numbers -> cleanup)
try {
  await cleanupSeedUsers()
  console.log('Seeding 12 users & 60 live attempts (+ 12 AI calls + 12 scam checks)...')
  const { users, attemptCount, runStartIso } = await seedDataset()
  console.log(`✓ Seeded ${users.length} tagged users and ${attemptCount} live attempts`)
  await verifyAuthenticatedRoleBlocked(users[0])
  await verifyExpectedMetrics(runStartIso)
  console.log('\nALL ANALYTICS RPC, K-ANONYMITY, AND AUTHENTICATED-42501 CHECKS PASSED!')
} finally {
  const removed = await cleanupSeedUsers()
  console.log(`Cleanup: removed ${removed} tagged seed users.`)
}
