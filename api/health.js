import { handle, json } from './_lib/http.js'
import { publicClient } from './_lib/supabase.js'

export async function GET(request) {
  return handle(request, async () => {
    const started = Date.now()
    const { count, error } = await publicClient()
      .from('simulations')
      .select('id', { count: 'exact', head: true })

    if (error) {
      console.error('[api/health] database check failed:', error)
      return json(503, { ok: false, db: 'error' })
    }

    return json(200, {
      ok: true,
      db: 'ok',
      simulations: count ?? 0,
      latencyMs: Date.now() - started,
    })
  })
}
