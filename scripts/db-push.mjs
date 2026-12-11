import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

function loadEnvLocal() {
  const envPath = resolve(process.cwd(), '.env.local')
  const raw = readFileSync(envPath, 'utf8')
  const env = {}
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue
    const eq = trimmed.indexOf('=')
    if (eq === -1) continue
    const key = trimmed.slice(0, eq).trim()
    let val = trimmed.slice(eq + 1).trim()
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1)
    }
    env[key] = val
  }
  return env
}

const fileEnv = loadEnvLocal()
const dbUrl = process.env.POSTGRES_URL_NON_POOLING || fileEnv.POSTGRES_URL_NON_POOLING

if (!dbUrl) {
  console.error('Missing POSTGRES_URL_NON_POOLING in environment or .env.local')
  process.exit(1)
}

const npxCmd = process.platform === 'win32' ? 'npx.cmd' : 'npx'
const result = spawnSync(npxCmd, ['supabase', 'db', 'push', '--db-url', dbUrl, '--yes'], {
  stdio: 'inherit',
  shell: process.platform === 'win32',
})

process.exit(result.status ?? 1)
