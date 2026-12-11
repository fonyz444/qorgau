import { describe, expect, it } from 'vitest'
import { gradeAttempt, gradeScenario, GradingError } from './grading.js'
import { getNode, getScenariosByType, isTerminalNode } from './scenarios.js'

function findPathToOutcome(scenario, targetOutcome) {
  function dfs(nodeId, path, visited) {
    if (visited.has(nodeId)) return null
    const node = getNode(scenario, nodeId)
    if (!node) return null
    if (isTerminalNode(node)) {
      return node.outcome === targetOutcome ? path : null
    }
    const nextVisited = new Set(visited)
    nextVisited.add(nodeId)
    for (let i = 0; i < node.replies.length; i += 1) {
      const found = dfs(node.replies[i].nextNodeId, [...path, i], nextVisited)
      if (found) return found
    }
    return null
  }
  return dfs(scenario.startNodeId, [], new Set())
}

describe('gradeScenario', () => {
  it('grades every phishing scenario accurately', () => {
    const phishing = getScenariosByType('phishing')
    expect(phishing).toHaveLength(3)

    for (const sc of phishing) {
      const correctIdx = sc.options.findIndex((o) => o.isCorrect)
      const wrongIdx = sc.options.findIndex((o) => !o.isCorrect)
      expect(gradeScenario(sc, { scenarioId: sc.id, optionIndex: correctIdx })).toBe(10)
      expect(gradeScenario(sc, { scenarioId: sc.id, optionIndex: wrongIdx })).toBe(0)
      expect(() => gradeScenario(sc, { scenarioId: sc.id, optionIndex: 99 })).toThrow(GradingError)
    }
  })

  it('grades every fake-website scenario accurately (perfect, missed, false positive, unknown id)', () => {
    const sites = getScenariosByType('fake-website')
    expect(sites).toHaveLength(3)

    for (const sc of sites) {
      const suspiciousIds = sc.elements.filter((el) => el.isSuspicious).map((el) => el.id)
      const safeId = sc.elements.find((el) => !el.isSuspicious).id

      expect(gradeScenario(sc, { scenarioId: sc.id, flaggedIds: suspiciousIds })).toBe(10)
      expect(gradeScenario(sc, { scenarioId: sc.id, flaggedIds: suspiciousIds.slice(1) })).toBe(0)
      expect(gradeScenario(sc, { scenarioId: sc.id, flaggedIds: [...suspiciousIds, safeId] })).toBe(0)
      expect(() => gradeScenario(sc, { scenarioId: sc.id, flaggedIds: ['nonexistent-id'] })).toThrow(GradingError)
    }
  })

  it('grades every scam-call scenario accurately (safe, scammed, unfinished, invalid reply)', () => {
    const calls = getScenariosByType('scam-call')
    expect(calls).toHaveLength(3)

    for (const sc of calls) {
      const safePath = findPathToOutcome(sc, 'safe')
      const scammedPath = findPathToOutcome(sc, 'scammed')
      expect(safePath).toBeTruthy()
      expect(scammedPath).toBeTruthy()

      expect(gradeScenario(sc, { scenarioId: sc.id, replyPath: safePath })).toBe(10)
      expect(gradeScenario(sc, { scenarioId: sc.id, replyPath: scammedPath })).toBe(0)
      expect(() => gradeScenario(sc, { scenarioId: sc.id, replyPath: [99] })).toThrow(GradingError)
      if (safePath.length > 1) {
        expect(() => gradeScenario(sc, { scenarioId: sc.id, replyPath: safePath.slice(0, 1) })).toThrow(GradingError)
      }
      expect(() => gradeScenario(sc, { scenarioId: sc.id, replyPath: [...safePath, 0] })).toThrow(GradingError)
    }
  })
})

describe('gradeAttempt', () => {
  it('sums scores across all scenarios of a simulation', () => {
    const phishing = getScenariosByType('phishing')
    const answers = phishing.map((sc, idx) => ({
      scenarioId: sc.id,
      optionIndex: idx === 0 ? sc.options.findIndex((o) => !o.isCorrect) : sc.options.findIndex((o) => o.isCorrect),
    }))
    const graded = gradeAttempt(phishing, answers)
    expect(graded.score).toBe(20)
    expect(graded.maxScore).toBe(30)
    expect(graded.results).toHaveLength(3)
  })

  it('rejects missing or duplicate scenarios', () => {
    const phishing = getScenariosByType('phishing')
    expect(() => gradeAttempt(phishing, [{ scenarioId: phishing[0].id, optionIndex: 0 }])).toThrow(GradingError)
    expect(() =>
      gradeAttempt(phishing, [
        { scenarioId: phishing[0].id, optionIndex: 0 },
        { scenarioId: phishing[0].id, optionIndex: 0 },
        { scenarioId: phishing[1].id, optionIndex: 0 },
      ]),
    ).toThrow(GradingError)
  })
})
