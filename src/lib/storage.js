import { ACTIVE_SIMULATIONS } from './simulations.js'
import { MAX_SIMULATION_SCORE } from './scoring.js'

const STORAGE_KEY = 'qorgau.progress.v1'
const PENDING_KEY = 'qorgau.pending.v1'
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

/** Reads queued offline attempts waiting to be synced to /api/attempts. */
export function loadPendingAttempts() {
  try {
    const raw = window.localStorage.getItem(PENDING_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.filter((item) => item && VALID_IDS.has(item.simulationId)) : []
  } catch {
    return []
  }
}

/** Appends/replaces a pending offline attempt for a simulation. */
export function queuePendingAttempt(attempt) {
  try {
    const existing = loadPendingAttempts().filter((item) => item.simulationId !== attempt.simulationId)
    window.localStorage.setItem(PENDING_KEY, JSON.stringify([...existing, attempt]))
    return true
  } catch {
    return false
  }
}

/** Clears queued offline attempts. */
export function clearPendingAttempts() {
  try {
    window.localStorage.removeItem(PENDING_KEY)
    return true
  } catch {
    return false
  }
}
