import { ACTIVE_SIMULATIONS } from './simulations.js'
import { MAX_SIMULATION_SCORE } from './scoring.js'

const STORAGE_KEY = 'qorgau.progress.v1'
const VALID_IDS = new Set(ACTIVE_SIMULATIONS.map((sim) => sim.id))

/**
 * Validates raw parsed data from localStorage so corrupt or outdated entries
 * never crash the app. Returns a clean map of { [simId]: { score, maxScore, completedAt } }.
 */
function sanitizeProgress(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  const clean = {}

  for (const [id, entry] of Object.entries(raw)) {
    if (!VALID_IDS.has(id)) continue
    if (!entry || typeof entry !== 'object') continue

    const maxScore =
      typeof entry.maxScore === 'number' && Number.isFinite(entry.maxScore) && entry.maxScore > 0
        ? entry.maxScore
        : MAX_SIMULATION_SCORE

    if (typeof entry.score !== 'number' || !Number.isFinite(entry.score)) continue
    const score = Math.max(0, Math.min(maxScore, Math.round(entry.score)))
    const completedAt = typeof entry.completedAt === 'string' ? entry.completedAt : ''

    clean[id] = { score, maxScore, completedAt }
  }

  return clean
}

/** Reads saved progress from localStorage. Always returns an object. */
export function loadProgress() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return {}
    return sanitizeProgress(JSON.parse(raw))
  } catch {
    return {}
  }
}

/** Writes the full progress map to localStorage. Silently ignores storage errors. */
export function saveProgress(progress) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(progress))
    return true
  } catch {
    return false
  }
}

/** Removes saved progress from localStorage. Silently ignores storage errors. */
export function clearProgress() {
  try {
    window.localStorage.removeItem(STORAGE_KEY)
    return true
  } catch {
    return false
  }
}
