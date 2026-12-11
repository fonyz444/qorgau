import { ACTIVE_SIMULATIONS } from './simulations.js'

/**
 * Scoring rules (pure functions, no React).
 * 10 points per scenario, 3 scenarios per simulation.
 */
export const POINTS_PER_SCENARIO = 10
export const SCENARIOS_PER_SIMULATION = 3
export const MAX_SIMULATION_SCORE = POINTS_PER_SCENARIO * SCENARIOS_PER_SIMULATION // 30
export const MAX_TOTAL_SCORE = MAX_SIMULATION_SCORE * ACTIVE_SIMULATIONS.length

/** Phishing: 10 points for choosing the correct option. */
export function scorePhishing(option) {
  return option?.isCorrect ? POINTS_PER_SCENARIO : 0
}

/**
 * Fake website: compares the flagged element ids with the suspicious ones.
 * 10 points only if every suspicious element is flagged and nothing else is.
 */
export function evaluateFakeWebsite(elements, flaggedIds) {
  const flagged = new Set(flaggedIds)
  const found = elements.filter((el) => el.isSuspicious && flagged.has(el.id))
  const missed = elements.filter((el) => el.isSuspicious && !flagged.has(el.id))
  const falsePositives = elements.filter((el) => !el.isSuspicious && flagged.has(el.id))
  const points = missed.length === 0 && falsePositives.length === 0 ? POINTS_PER_SCENARIO : 0
  return { found, missed, falsePositives, points }
}

/** Scam call: 10 points only if the dialogue ends in a "safe" outcome. */
export function scoreScamCall(terminalNode) {
  return terminalNode?.outcome === 'safe' ? POINTS_PER_SCENARIO : 0
}
