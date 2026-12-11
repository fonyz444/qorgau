import { handle, json } from './_lib/http.js'
import { publicClient } from './_lib/supabase.js'

export async function GET(request) {
  return handle(request, async () => {
    const { data, error } = await publicClient()
      .from('simulations')
      .select('id, icon, enabled, sort_order')
      .order('sort_order', { ascending: true })

    if (error) {
      console.error('[api/simulations] query failed:', error)
      throw error
    }

    return json(
      200,
      {
        simulations: (data ?? []).map((row) => ({
          id: row.id,
          icon: row.icon,
          enabled: row.enabled,
        })),
      },
      { 'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600' },
    )
  })
}
