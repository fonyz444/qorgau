import { gradeAttempt } from '../src/lib/grading.js'
import { AttemptRequestSchema } from '../src/lib/schemas.js'
import { buildVulnerabilityProfile } from '../src/lib/vulnerabilityProfile.js'
import { requireUser } from './_lib/auth.js'
import { handle, HttpError, json, parseJsonBody } from './_lib/http.js'
import { adminClient, userClient } from './_lib/supabase.js'

const MIN_DURATION_MS = 1000 // 1 second
const MAX_DURATION_MS = 2 * 60 * 60 * 1000 // 2 hours

function clampDurationMs(raw) {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return null
  return Math.max(MIN_DURATION_MS, Math.min(MAX_DURATION_MS, Math.round(raw)))
}

export async function GET(request) {
  return handle(request, async () => {
    const user = await requireUser(request)
    const client = userClient(user.token)

    const [
      { data: attempts, error: attErr },
      { data: attemptAnswers, error: ansErr },
      { data: aiCallSessions, error: callErr },
      { data: scamChecks, error: checkErr },
      { data: scenarios, error: scenErr },
    ] = await Promise.all([
      client
        .from('attempts')
        .select('id, simulation_id, score, max_score, attempt_number, duration_ms, locale, results, completed_at')
        .eq('user_id', user.id)
        .eq('source', 'live')
        .order('completed_at', { ascending: false })
        .limit(50),
      client
        .from('attempt_answers')
        .select('attempt_id, simulation_id, scenario_id, points, is_correct, missed_signs, completed_at')
        .eq('user_id', user.id)
        .order('completed_at', { ascending: false })
        .limit(200),
      client
        .from('ai_call_sessions')
        .select('id, persona_id, locale, status, score, turns, debrief, created_at')
        .eq('user_id', user.id)
        .in('status', ['safe', 'scammed'])
        .order('created_at', { ascending: false })
        .limit(30),
      client
        .from('scam_checks')
        .select('id, verdict, risk_score, created_at')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(50),
      client
        .from('scenarios')
        .select('id, content')
        .eq('status', 'published'),
    ])

    for (const [label, err] of [
      ['attempts', attErr],
      ['attempt_answers', ansErr],
      ['ai_call_sessions', callErr],
      ['scam_checks', checkErr],
      ['scenarios', scenErr],
    ]) {
      if (err) {
        console.error(`[api/attempts] GET ${label} failed:`, err)
        throw err
      }
    }

    const scenarioTitles = {}
    for (const row of scenarios ?? []) {
      scenarioTitles[row.id] = {
        kk: row.content?.kk?.title || row.content?.ru?.title || row.content?.en?.title || row.id,
        ru: row.content?.ru?.title || row.content?.en?.title || row.id,
        en: row.content?.en?.title || row.id,
      }
    }

    const insights = buildVulnerabilityProfile({
      attempts: attempts ?? [],
      attemptAnswers: attemptAnswers ?? [],
      aiCallSessions: aiCallSessions ?? [],
      scamChecks: scamChecks ?? [],
      scenarioTitles,
    })

    return json(200, insights)
  })
}

export async function POST(request) {
  return handle(request, async () => {
    const user = await requireUser(request)
    const body = AttemptRequestSchema.parse(await parseJsonBody(request))
    const clampedDurationMs = clampDurationMs(body.durationMs)

    const admin = adminClient()
    const { data: scenarioRows, error: fetchError } = await admin
      .from('scenarios')
      .select('id, content, sort_order')
      .eq('simulation_id', body.simulationId)
      .eq('status', 'published')
      .order('sort_order', { ascending: true })

    if (fetchError) {
      console.error('[api/attempts] failed to load scenarios:', fetchError)
      throw fetchError
    }

    const authoritativeScenarios = (scenarioRows ?? [])
      .map((row) => row.content?.en)
      .filter(Boolean)

    if (authoritativeScenarios.length === 0) {
      throw new HttpError(404, 'no_scenarios', 'No published scenarios found for this simulation')
    }

    const graded = gradeAttempt(authoritativeScenarios, body.answers)

    const { data: inserted, error: insertError } = await admin
      .from('attempts')
      .insert({
        user_id: user.id,
        simulation_id: body.simulationId,
        score: graded.score,
        max_score: graded.maxScore,
        results: graded.results,
        locale: body.locale,
        source: 'live',
        duration_ms: clampedDurationMs,
      })
      .select('id, simulation_id, score, max_score, completed_at')
      .single()

    if (insertError) {
      console.error('[api/attempts] failed to insert attempt:', insertError)
      throw insertError
    }

    return json(201, {
      id: inserted.id,
      simulationId: inserted.simulation_id,
      score: inserted.score,
      maxScore: inserted.max_score,
      completedAt: inserted.completed_at,
      results: graded.results,
    })
  })
}
