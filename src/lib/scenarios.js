import scenarios from '../data/scenarios.json' with { type: 'json' }
export { getNode, isTerminalNode } from './scenarioGraph.js'

/** All scenarios of one type ("phishing" | "fake-website" | "scam-call"), in file order. */
export function getScenariosByType(type) {
  return scenarios.filter((scenario) => scenario.type === type)
}
