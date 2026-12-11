import { z } from 'zod'
import { PERSONA_IDS } from './aiPersonas.js'
import { LocaleSchema } from './schemas.js'

export const PersonaIdSchema = z.enum(PERSONA_IDS)

// 1. Scam Checker (/api/ai/check-scam)
export const ScamCheckRequestSchema = z.object({
  text: z.string().trim().min(5).max(2500),
  locale: LocaleSchema.default('kk'),
})

export const ScamCheckOutputSchema = z.object({
  verdict: z.enum(['safe', 'suspicious', 'scam']),
  riskScore: z.number().int().min(0).max(100),
  headline: z.string().min(1),
  impersonatedEntity: z.string().nullable(),
  redFlags: z
    .array(
      z.object({
        label: z.string().min(1),
        quote: z.string(),
        explanation: z.string().min(1),
      }),
    )
    .max(6),
  safeActions: z.array(z.string().min(1)).min(2).max(4),
})

// 2. Live AI Scam Call (/api/ai/scam-call)
export const AiCallStartRequestSchema = z.object({
  action: z.literal('start'),
  personaId: PersonaIdSchema,
  locale: LocaleSchema.default('kk'),
})

export const AiCallReplyRequestSchema = z.object({
  action: z.literal('reply'),
  sessionId: z.string().uuid(),
  userText: z.string().trim().max(600).default(''),
  hangUp: z.boolean().default(false),
  locale: LocaleSchema.default('kk'),
})

export const AiCallRequestSchema = z.discriminatedUnion('action', [
  AiCallStartRequestSchema,
  AiCallReplyRequestSchema,
])

export const AiCallDebriefSchema = z.object({
  score: z.number().int().min(0).max(30),
  summary: z.string().min(1),
  strengths: z.array(z.string().min(1)).max(4),
  mistakes: z.array(z.string().min(1)).max(4),
  tips: z.array(z.string().min(1)).min(3).max(3),
})

export const AiCallTurnOutputSchema = z.object({
  callerReply: z.string(),
  turnAssessment: z.object({
    isSafe: z.boolean(),
    tactic: z.string().min(1),
    coachNote: z.string().min(1),
  }),
  callStatus: z.enum(['ongoing', 'safe', 'scammed']),
  debrief: AiCallDebriefSchema.nullable(),
})

// 3. Neural TTS (/api/ai/tts)
export const TtsRequestSchema = z.object({
  text: z.string().trim().min(1).max(500),
  locale: LocaleSchema.default('kk'),
  personaId: PersonaIdSchema.optional(),
})

// 4. AI Scenario Generator (/api/ai/generate-scenario)
export const GenerateScenarioRequestSchema = z.object({
  simulationId: z.enum(['phishing', 'fake-website']),
  topic: z.enum(['bank', 'egov', 'delivery', 'prize']).default('bank'),
  locale: LocaleSchema.default('kk'),
})
