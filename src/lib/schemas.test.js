import { describe, expect, it } from 'vitest'
import scenarios from '../data/scenarios.json'
import { AttemptRequestSchema, ImportProgressRequestSchema, ProfileUpdateSchema, ScenarioSchema } from './schemas.js'

describe('ScenarioSchema', () => {
  it('validates all 9 bundled scenarios', () => {
    expect(scenarios).toHaveLength(9)
    for (const sc of scenarios) {
      expect(() => ScenarioSchema.parse(sc)).not.toThrow()
    }
  })

  it('rejects a scam-call scenario with broken nextNodeId', () => {
    const broken = {
      id: 'broken-call',
      type: 'scam-call',
      title: 'Broken',
      startNodeId: 'n1',
      nodes: [
        {
          id: 'n1',
          scammerText: 'Hello',
          replies: [{ text: 'Hi', nextNodeId: 'missing', isSafe: true, explanation: 'ok' }],
        },
      ],
      tips: ['Tip 1'],
    }
    expect(ScenarioSchema.safeParse(broken).success).toBe(false)
  })
})

describe('API request schemas', () => {
  it('rejects invalid AttemptRequest payloads', () => {
    expect(AttemptRequestSchema.safeParse({ simulationId: 'unknown', answers: [] }).success).toBe(false)
    expect(
      AttemptRequestSchema.safeParse({
        simulationId: 'phishing',
        answers: [{ scenarioId: 'phishing-1', optionIndex: 1 }],
      }).success,
    ).toBe(true)
  })

  it('requires at least one field in ProfileUpdateSchema', () => {
    expect(ProfileUpdateSchema.safeParse({}).success).toBe(false)
    expect(ProfileUpdateSchema.safeParse({ display_name: 'Aigerim' }).success).toBe(true)
    expect(ProfileUpdateSchema.safeParse({ locale: 'kk' }).success).toBe(true)
  })

  it('accepts partial simulation subsets in ImportProgressRequestSchema', () => {
    expect(
      ImportProgressRequestSchema.safeParse({
        entries: { phishing: { score: 20, maxScore: 30 } },
      }).success,
    ).toBe(true)
    expect(
      ImportProgressRequestSchema.safeParse({
        entries: { unknown: { score: 10, maxScore: 30 } },
      }).success,
    ).toBe(false)
  })
})
