import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createClient } from '@supabase/supabase-js'
import { ScenarioSchema } from '../src/lib/schemas.js'
import { SIMULATIONS } from '../src/lib/simulations.js'

const supabaseUrl = process.env.SUPABASE_URL
const secretKey = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY

if (!supabaseUrl || !secretKey) {
  console.error('Missing SUPABASE_URL or SUPABASE_SECRET_KEY in environment (.env.local)')
  process.exit(1)
}

const supabase = createClient(supabaseUrl, secretKey, {
  auth: { persistSession: false, autoRefreshToken: false },
})

function loadValidated(relPath) {
  const fullPath = resolve(process.cwd(), relPath)
  const raw = JSON.parse(readFileSync(fullPath, 'utf8'))
  const map = new Map()
  raw.forEach((item, index) => {
    const parsed = ScenarioSchema.parse(item)
    map.set(parsed.id, { parsed, index })
  })
  return map
}

const enMap = loadValidated('src/data/scenarios.json')
const kkMap = loadValidated('src/data/scenarios.kk.json')
const ruMap = loadValidated('src/data/scenarios.ru.json')

const validatedScenarios = []
for (const [id, { parsed: en, index }] of enMap.entries()) {
  const kk = kkMap.get(id)?.parsed
  const ru = ruMap.get(id)?.parsed
  if (!kk || !ru) {
    console.error(`Missing kk or ru translation for scenario "${id}"`)
    process.exit(1)
  }

  validatedScenarios.push({
    id,
    simulation_id: en.type,
    source: 'curated',
    status: 'published',
    content: { en, kk, ru },
    sort_order: index,
  })
}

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

console.log(`Seeded ${simulationRows.length} simulations and ${validatedScenarios.length} scenarios (en/kk/ru).`)
