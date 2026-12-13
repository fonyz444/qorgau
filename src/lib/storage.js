import { ACTIVE_SIMULATIONS } from './simulations.js'

const PENDING_KEY = 'qorgau.pending.v1'
const VALID_IDS = new Set(ACTIVE_SIMULATIONS.map((sim) => sim.id))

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
