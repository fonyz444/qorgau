import { describe, expect, it } from 'vitest'
import { toGeminiJsonSchema } from '../../api/_lib/gemini.js'
import { AI_PERSONAS } from './aiPersonas.js'
import { AiCallTurnOutputSchema, GenerateScenarioRequestSchema, ScamCheckOutputSchema } from './aiSchemas.js'
import { PhishingScenarioSchema } from './schemas.js'

describe('AI personas & schemas', () => {
  it('defines kk, ru, and en copy for all 4 scam call personas', () => {
    expect(AI_PERSONAS).toHaveLength(4)
    for (const p of AI_PERSONAS) {
      for (const loc of ['kk', 'ru', 'en']) {
        expect(p.callerName[loc]?.length).toBeGreaterThan(2)
        expect(p.title[loc]?.length).toBeGreaterThan(2)
        expect(p.description[loc]?.length).toBeGreaterThan(10)
        expect(p.openingLine[loc]?.length).toBeGreaterThan(15)
      }
    }
  })

  it('converts Zod v4 schemas into clean Gemini-compatible JSON Schema', () => {
    const checkSchema = toGeminiJsonSchema(ScamCheckOutputSchema)
    expect(checkSchema.$schema).toBeUndefined()
    expect(checkSchema.properties.headline.minLength).toBeUndefined()
    expect(Array.isArray(checkSchema.properties.impersonatedEntity.anyOf)).toBe(true)

    const phishingSchema = toGeminiJsonSchema(PhishingScenarioSchema)
    expect(phishingSchema.properties.type.enum).toEqual(['phishing'])

    const callSchema = toGeminiJsonSchema(AiCallTurnOutputSchema)
    expect(callSchema.properties.callStatus.enum).toEqual(['ongoing', 'safe', 'scammed'])
  })

  it('validates GenerateScenarioRequestSchema defaults', () => {
    const parsed = GenerateScenarioRequestSchema.parse({ simulationId: 'fake-website' })
    expect(parsed.topic).toBe('bank')
    expect(parsed.locale).toBe('kk')
  })
})
