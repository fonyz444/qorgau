import { MAX_SIMULATION_SCORE } from '../../src/lib/scoring.js'

export async function fetchUserProgressSummary(client, userId) {
  const [{ data: rows, error: progError }, { data: simRows, error: simError }] = await Promise.all([
    client
      .from('user_progress')
      .select('simulation_id, score, max_score, completed_at')
      .eq('user_id', userId),
    client.from('simulations').select('id').eq('enabled', true),
  ])

  if (progError) {
    console.error('[api/progress] user_progress query failed:', progError)
    throw progError
  }
  if (simError) {
    console.error('[api/progress] simulations query failed:', simError)
    throw simError
  }

  const activeIds = new Set((simRows ?? []).map((s) => s.id))
  const progress = {}
  let totalScore = 0
  let completedCount = 0

  for (const row of rows ?? []) {
    if (!activeIds.has(row.simulation_id)) continue
    progress[row.simulation_id] = {
      score: row.score,
      maxScore: row.max_score,
      completedAt: row.completed_at,
    }
    totalScore += row.score
    completedCount += 1
  }

  const totalSimulations = activeIds.size
  return {
    progress,
    totalScore,
    maxTotalScore: totalSimulations * MAX_SIMULATION_SCORE,
    completedCount,
    totalSimulations,
  }
}
