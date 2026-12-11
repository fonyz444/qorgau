/**
 * Simulation catalogue. `id` is used in the route (/simulations/:id)
 * and matches the `type` field of scenarios in src/data/scenarios.json.
 * Titles and descriptions live in src/i18n/en.js under `simulations.<id>`.
 */
export const SIMULATIONS = [
  { id: 'phishing', icon: 'message', enabled: true },
  { id: 'fake-website', icon: 'globe', enabled: true },
  { id: 'scam-call', icon: 'phone', enabled: true },
  { id: 'deepfakes', icon: 'video', enabled: false },
]

export const ACTIVE_SIMULATIONS = SIMULATIONS.filter((sim) => sim.enabled)

/** Returns an active simulation by id, or null for unknown / disabled ids. */
export function getSimulation(id) {
  return ACTIVE_SIMULATIONS.find((sim) => sim.id === id) ?? null
}
