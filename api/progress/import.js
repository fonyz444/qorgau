import { ImportProgressRequestSchema } from '../../src/lib/schemas.js'
import { MAX_SIMULATION_SCORE } from '../../src/lib/scoring.js'
import { requireUser } from '../_lib/auth.js'
import { handle, json, parseJsonBody } from '../_lib/http.js'
import { adminClient, userClient } from '../_lib/supabase.js'
import { fetchUserProgressSummary } from '../_lib/progress.js'

export async function POST(request) {
  return handle(request, async () => {
    const user = await requireUser(request)
    const body = ImportProgressRequestSchema.parse(await parseJsonBody(request))

    const uClient = userClient(user.token)
    const existing = await fetchUserProgressSummary(uClient, user.id)

    const rowsToInsert = []
    for (const [simulationId, entry] of Object.entries(body.entries)) {
      // Never overwrite existing cloud progress with unverified guest data.
      if (!entry || existing.progress[simulationId]) continue

      const maxScore = Math.min(MAX_SIMULATION_SCORE, Math.max(10, entry.maxScore))
      const score = Math.min(maxScore, Math.max(0, entry.score))
      const parsedDate = entry.completedAt ? new Date(entry.completedAt) : null
      const completedAt =
        parsedDate && !Number.isNaN(parsedDate.getTime()) && parsedDate.getTime() <= Date.now()
          ? parsedDate.toISOString()
          : new Date().toISOString()

      rowsToInsert.push({
        user_id: user.id,
        simulation_id: simulationId,
        score,
        max_score: maxScore,
        results: [],
        locale: 'en',
        source: 'guest_import',
        completed_at: completedAt,
      })
    }

    if (rowsToInsert.length > 0) {
      const { error } = await adminClient().from('attempts').insert(rowsToInsert)
      if (error) {
        console.error('[api/progress/import] insert failed:', error)
        throw error
      }
    }

    const updated = await fetchUserProgressSummary(uClient, user.id)
    return json(200, {
      importedCount: rowsToInsert.length,
      ...updated,
    })
  })
}
