import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createClient } from '@supabase/supabase-js'
import { SIMULATIONS } from '../src/lib/simulations.js'
import { ScenarioSchema } from '../src/lib/schemas.js'

const supabaseUrl = process.env.SUPABASE_URL
const secretKey = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY

if (!supabaseUrl || !secretKey) {
  console.error('Missing SUPABASE_URL or SUPABASE_SECRET_KEY in environment (.env.local)')
  process.exit(1)
}

const supabase = createClient(supabaseUrl, secretKey, {
  auth: { persistSession: false, autoRefreshToken: false },
})

const scenariosPath = resolve(process.cwd(), 'src/data/scenarios.json')
const rawScenarios = JSON.parse(readFileSync(scenariosPath, 'utf8'))

const validatedScenarios = rawScenarios.map((item, index) => {
  const parsed = ScenarioSchema.parse(item)
  return {
    id: parsed.id,
    simulation_id: parsed.type,
    source: 'curated',
    status: 'published',
    content: { en: parsed },
    sort_order: index,
  }
})

const simulationRows = SIMULATIONS.map((sim, index) => ({
  id: sim.id,
  icon: sim.icon,
  enabled: sim.enabled,
  sort_order: index,
}))

const { error: simError } = await supabase
  .from('simulations')
  .upsert(simulationRows, { onConflict: 'id' })

if (simError) {
  console.error('Failed to upsert simulations:', simError.message)
  process.exit(1)
}

const { error: scenError } = await supabase
  .from('scenarios')
  .upsert(validatedScenarios, { onConflict: 'id' })

if (scenError) {
  console.error('Failed to upsert scenarios:', scenError.message)
  process.exit(1)
}

console.log(`Seeded ${simulationRows.length} simulations and ${validatedScenarios.length} scenarios.`)
