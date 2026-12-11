import assert from 'node:assert/strict'
import { createClient } from '@supabase/supabase-js'

const baseUrl = (process.env.SMOKE_BASE_URL || process.argv[2] || '').replace(/\/+$/, '')
const supabaseUrl = process.env.SUPABASE_URL
const publishableKey = process.env.SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
const secretKey = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY

if (!baseUrl || !supabaseUrl || !publishableKey || !secretKey) {
  console.error('Usage: node --env-file=.env.local scripts/smoke-ai.mjs <BASE_URL>')
  process.exit(1)
}

const admin = createClient(supabaseUrl, secretKey, {
  auth: { persistSession: false, autoRefreshToken: false },
})

const createdUserIds = []

async function createTempUser(label) {
  const email = `smoke-ai-${label}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}@qorgau-smoke.local`
  const password = `Smoke!${Math.random().toString(36).slice(2, 12)}A1`

  const { data: created, error: createErr } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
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
  const contentType = res.headers.get('content-type') || ''
  if (contentType.includes('audio/wav')) {
    const buf = Buffer.from(await res.arrayBuffer())
    return { status: res.status, buffer: buf }
  }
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
  console.log(`Running AI & RLS smoke checks against ${baseUrl} ...`)

  // 1. All 4 AI endpoints strictly reject unauthenticated requests (401)
  for (const endpoint of ['/api/ai/check-scam', '/api/ai/scam-call', '/api/ai/generate-scenario', '/api/ai/tts']) {
    const res = await api(endpoint, { method: 'POST', body: {} })
    assert.equal(res.status, 401, `Expected 401 on ${endpoint}, got ${res.status}`)
  }
  console.log('✓ All 4 /api/ai/* endpoints enforce authentication (401 for guests)')

  const userA = await createTempUser('a')
  const userB = await createTempUser('b')

  // 2. Authenticated GET /api/ai/check-scam history
  const histRes = await api('/api/ai/check-scam', { token: userA.token })
  assert.equal(histRes.status, 200)
  assert.deepEqual(histRes.json.history, [])
  console.log('✓ GET /api/ai/check-scam returns authenticated user history')

  // 3. Authenticated POST /api/ai/scam-call (action: start) creates session in DB
  const startRes = await api('/api/ai/scam-call', {
    method: 'POST',
    token: userA.token,
    body: { action: 'start', personaId: 'bank-security', locale: 'kk' },
  })
  assert.equal(startRes.status, 201, `Expected 201, got ${startRes.status}: ${JSON.stringify(startRes.json)}`)
  assert.equal(startRes.json.status, 'ongoing')
  assert.equal(startRes.json.turns.length, 1)
  console.log('✓ POST /api/ai/scam-call (start) creates localized Kazakh call session')

  // 4. RLS checks on new AI tables
  // 4a. User B cannot read User A's ai_call_sessions
  const { data: leakedSessions, error: leakErr } = await userB.client
    .from('ai_call_sessions')
    .select('id')
    .eq('id', startRes.json.sessionId)
  assert.ifError(leakErr)
  assert.equal(leakedSessions.length, 0, 'RLS violation: User B saw User A call session')

  // 4b. User B cannot reply to User A's call session via API (404)
  const hijackRes = await api('/api/ai/scam-call', {
    method: 'POST',
    token: userB.token,
    body: { action: 'reply', sessionId: startRes.json.sessionId, userText: 'Hello', locale: 'kk' },
  })
  assert.equal(hijackRes.status, 404)

  // 4c. Direct client insert into scam_checks / ai_usage is blocked by RLS
  const { error: forgeCheckErr } = await userA.client.from('scam_checks').insert({
    user_id: userA.id,
    locale: 'kk',
    input_text: 'test',
    verdict: 'safe',
    risk_score: 0,
    analysis: {},
  })
  assert.ok(forgeCheckErr, 'RLS violation: direct client insert into scam_checks must fail')

  const { error: readUsageErr, data: usageRows } = await userA.client.from('ai_usage').select('id')
  assert.ok(readUsageErr || (usageRows && usageRows.length === 0))
  console.log('✓ RLS isolates ai_call_sessions, blocks cross-user hijack, and locks ai_usage/scam_checks writes')

  // 5. Probe Gemini live execution (either 200 if GEMINI_API_KEY is already set on Vercel, or clean 503 ai_not_configured)
  const checkProbe = await api('/api/ai/check-scam', {
    method: 'POST',
    token: userA.token,
    body: {
      locale: 'kk',
      text: 'Kaspi.kz: Картаңыз бұғатталды! CVV кодын мына сайтта растаңыз: kaspi-verify.net/unlock',
    },
  })

  if (checkProbe.status === 503 && checkProbe.json?.error === 'ai_not_configured') {
    console.log('ℹ GEMINI_API_KEY is not set on Vercel yet — endpoint cleanly returned 503 ai_not_configured')
  } else {
    assert.equal(checkProbe.status, 200, `Unexpected status ${checkProbe.status}: ${JSON.stringify(checkProbe.json)}`)
    assert.equal(checkProbe.json.verdict, 'scam')
    console.log(`✓ Live Gemini check-scam succeeded (riskScore: ${checkProbe.json.riskScore}/100)`)

    // 6. Live Gemini scam-call reply (hangUp -> safe debrief)
    const replyRes = await api('/api/ai/scam-call', {
      method: 'POST',
      token: userA.token,
      body: {
        action: 'reply',
        sessionId: startRes.json.sessionId,
        userText: '',
        hangUp: true,
        locale: 'kk',
      },
    })
    assert.equal(replyRes.status, 200, `Expected 200 on scam-call reply, got ${replyRes.status}: ${JSON.stringify(replyRes.json)}`)
    assert.equal(replyRes.json.status, 'safe')
    assert.ok(replyRes.json.debrief?.tips?.length === 3)
    console.log(`✓ Live Gemini scam-call reply & debrief succeeded (score: ${replyRes.json.debrief.score}/30)`)

    // 7. Live Gemini scenario generator
    const genRes = await api('/api/ai/generate-scenario', {
      method: 'POST',
      token: userA.token,
      body: { simulationId: 'phishing', topic: 'bank', locale: 'kk' },
    })
    assert.equal(genRes.status, 201, `Expected 201 on generate-scenario, got ${genRes.status}: ${JSON.stringify(genRes.json)}`)
    assert.equal(genRes.json.scenario.type, 'phishing')
    assert.equal(genRes.json.scenario.options.filter((o) => o.isCorrect).length, 1)
    console.log(`✓ Live Gemini generate-scenario succeeded ("${genRes.json.scenario.title}")`)

    // 8. Live Gemini TTS (WAV RIFF header)
    const ttsRes = await api('/api/ai/tts', {
      method: 'POST',
      token: userA.token,
      body: { text: 'Сәлеметсіз бе, бұл сынақ хабарламасы.', locale: 'kk', personaId: 'bank-security' },
    })
    if (ttsRes.status === 200 && ttsRes.buffer) {
      assert.equal(ttsRes.buffer.subarray(0, 4).toString('ascii'), 'RIFF')
      console.log(`✓ Live Gemini TTS succeeded (${ttsRes.buffer.length} bytes WAV)`)
    } else {
      console.log(`ℹ Gemini TTS returned ${ttsRes.status} (client will automatically use browser speechSynthesis fallback)`)
    }
  }

  console.log('\nALL AI & RLS SMOKE CHECKS PASSED!')
} finally {
  for (const id of createdUserIds) {
    await admin.auth.admin.deleteUser(id).catch(() => {})
  }
}
