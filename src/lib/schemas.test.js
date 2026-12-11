import { describe, expect, it } from 'vitest'
import scenarios from '../data/scenarios.json'
import scenariosKk from '../data/scenarios.kk.json'
import scenariosRu from '../data/scenarios.ru.json'
import { AttemptRequestSchema, ImportProgressRequestSchema, ProfileUpdateSchema, ScenarioSchema } from './schemas.js'

function structuralSignature(sc) {
  if (sc.type === 'phishing') {
    return {
      id: sc.id,
      type: sc.type,
      channel: sc.channel,
      options: sc.options.map((o) => o.isCorrect),
    }
  }
  if (sc.type === 'fake-website') {
    return {
      id: sc.id,
      type: sc.type,
      url: sc.url,
      hasHttps: sc.hasHttps,
      elements: sc.elements.map((e) => ({ id: e.id, isSuspicious: e.isSuspicious })),
    }
  }
  return {
    id: sc.id,
    type: sc.type,
    startNodeId: sc.startNodeId,
    nodes: sc.nodes.map((n) => ({
      id: n.id,
      outcome: n.outcome ?? null,
      replies: n.replies.map((r) => ({ nextNodeId: r.nextNodeId, isSafe: r.isSafe })),
    })),
  }
}

describe('ScenarioSchema', () => {
  it('validates all 9 bundled scenarios across en, kk, and ru with full structural parity', () => {
    expect(scenarios).toHaveLength(9)
    expect(scenariosKk).toHaveLength(9)
    expect(scenariosRu).toHaveLength(9)

    for (let i = 0; i < scenarios.length; i += 1) {
      const en = ScenarioSchema.parse(scenarios[i])
      const kk = ScenarioSchema.parse(scenariosKk[i])
      const ru = ScenarioSchema.parse(scenariosRu[i])

      expect(structuralSignature(kk)).toEqual(structuralSignature(en))
      expect(structuralSignature(ru)).toEqual(structuralSignature(en))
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
