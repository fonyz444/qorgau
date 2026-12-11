import { getNode, isTerminalNode } from './scenarioGraph.js'
import { evaluateFakeWebsite, POINTS_PER_SCENARIO, scorePhishing, scoreScamCall } from './scoring.js'

export class GradingError extends Error {
  constructor(code, message = code) {
    super(message)
    this.name = 'GradingError'
    this.code = code
  }
}

/**
 * Grades a single user answer against the authoritative scenario definition.
 * Throws GradingError if the answer structure is invalid for the scenario.
 */
export function gradeScenario(scenario, answer) {
  if (!scenario || !answer) {
    throw new GradingError('missing_answer', 'Scenario or answer is missing')
  }

  switch (scenario.type) {
    case 'phishing': {
      const idx = answer.optionIndex
      if (typeof idx !== 'number' || !Number.isInteger(idx) || idx < 0 || idx >= scenario.options.length) {
        throw new GradingError('invalid_option', `Invalid optionIndex for scenario "${scenario.id}"`)
      }
      return scorePhishing(scenario.options[idx])
    }

    case 'fake-website': {
      if (!Array.isArray(answer.flaggedIds)) {
        throw new GradingError('invalid_flags', `Missing flaggedIds for scenario "${scenario.id}"`)
      }
      const validElementIds = new Set(scenario.elements.map((el) => el.id))
      const uniqueFlags = []
      const seen = new Set()
      for (const id of answer.flaggedIds) {
        if (!validElementIds.has(id)) {
          throw new GradingError('invalid_element', `Unknown element "${id}" in scenario "${scenario.id}"`)
        }
        if (!seen.has(id)) {
          seen.add(id)
          uniqueFlags.push(id)
        }
      }
      return evaluateFakeWebsite(scenario.elements, uniqueFlags).points
    }

    case 'scam-call': {
      if (!Array.isArray(answer.replyPath) || answer.replyPath.length === 0) {
        throw new GradingError('invalid_reply_path', `Missing replyPath for scenario "${scenario.id}"`)
      }
      let node = getNode(scenario, scenario.startNodeId)
      if (!node) {
        throw new GradingError('invalid_scenario', `Start node missing for scenario "${scenario.id}"`)
      }
      for (const replyIdx of answer.replyPath) {
        if (isTerminalNode(node)) {
          throw new GradingError('extra_replies', `Replies supplied after terminal node in "${scenario.id}"`)
        }
        if (typeof replyIdx !== 'number' || !Number.isInteger(replyIdx) || replyIdx < 0 || replyIdx >= node.replies.length) {
          throw new GradingError('invalid_reply', `Invalid reply index ${replyIdx} in scenario "${scenario.id}"`)
        }
        const reply = node.replies[replyIdx]
        node = getNode(scenario, reply.nextNodeId)
        if (!node) {
          throw new GradingError('broken_graph', `Broken nextNodeId "${reply.nextNodeId}" in "${scenario.id}"`)
        }
      }
      if (!isTerminalNode(node)) {
        throw new GradingError('unfinished_call', `Scam call "${scenario.id}" did not reach a terminal node`)
      }
      return scoreScamCall(node)
    }

    default:
      throw new GradingError('unsupported_type', `Unsupported scenario type "${scenario.type}"`)
  }
}

/**
 * Grades a complete simulation attempt.
 * Every published scenario for the simulation must be answered exactly once.
 */
export function gradeAttempt(scenarios, answers) {
  if (!Array.isArray(scenarios) || scenarios.length === 0) {
    throw new GradingError('no_scenarios', 'No scenarios available for simulation')
  }
  if (!Array.isArray(answers) || answers.length !== scenarios.length) {
    throw new GradingError(
      'scenario_mismatch',
      `Expected ${scenarios.length} answers, received ${Array.isArray(answers) ? answers.length : 0}`,
    )
  }

  const answerById = new Map()
  for (const ans of answers) {
    if (answerById.has(ans.scenarioId)) {
      throw new GradingError('duplicate_scenario', `Duplicate answer for scenario "${ans.scenarioId}"`)
    }
    answerById.set(ans.scenarioId, ans)
  }

  const results = scenarios.map((scenario) => {
    const answer = answerById.get(scenario.id)
    if (!answer) {
      throw new GradingError('scenario_mismatch', `Missing answer for scenario "${scenario.id}"`)
    }
    const points = gradeScenario(scenario, answer)
    return {
      scenarioId: scenario.id,
      points,
      answer,
    }
  })

  const score = results.reduce((sum, item) => sum + item.points, 0)
  const maxScore = scenarios.length * POINTS_PER_SCENARIO
  return { score, maxScore, results }
}
