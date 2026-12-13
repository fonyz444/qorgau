import { gradeAttempt } from '../src/lib/grading.js'
import { AttemptRequestSchema } from '../src/lib/schemas.js'
import { requireUser } from './_lib/auth.js'
import { handle, HttpError, json, parseJsonBody } from './_lib/http.js'
import { adminClient } from './_lib/supabase.js'

const MIN_DURATION_MS = 1000 // 1 second
const MAX_DURATION_MS = 2 * 60 * 60 * 1000 // 2 hours

function clampDurationMs(raw) {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return null
  return Math.max(MIN_DURATION_MS, Math.min(MAX_DURATION_MS, Math.round(raw)))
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
