import { ActiveSimulationIdSchema, LocaleSchema } from '../src/lib/schemas.js'
import { handle, HttpError, json } from './_lib/http.js'
import { publicClient } from './_lib/supabase.js'

export async function GET(request) {
  return handle(request, async () => {
    const url = new URL(request.url)
    const rawSimulation = url.searchParams.get('simulation')
    const rawLocale = url.searchParams.get('locale') || 'en'

    const simParsed = ActiveSimulationIdSchema.safeParse(rawSimulation)
    if (!simParsed.success) {
      throw new HttpError(400, 'invalid_simulation', 'Query parameter "simulation" must be a valid active simulation id')
    }

    const localeParsed = LocaleSchema.safeParse(rawLocale)
    const locale = localeParsed.success ? localeParsed.data : 'en'

    const { data, error } = await publicClient()
      .from('scenarios')
      .select('id, simulation_id, content, sort_order')
      .eq('simulation_id', simParsed.data)
      .eq('status', 'published')
      .order('sort_order', { ascending: true })

    if (error) {
      console.error('[api/scenarios] query failed:', error)
      throw error
    }

    const scenarios = (data ?? [])
      .map((row) => row.content?.[locale] ?? row.content?.en)
      .filter(Boolean)

    return json(
      200,
      {
        simulationId: simParsed.data,
        locale,
        scenarios,
      },
      { 'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600' },
    )
  })
}
