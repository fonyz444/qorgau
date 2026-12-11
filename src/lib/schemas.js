import { z } from 'zod'

export const LocaleSchema = z.enum(['kk', 'ru', 'en'])
export const ActiveSimulationIdSchema = z.enum(['phishing', 'fake-website', 'scam-call'])

const nonEmptyString = z.string().min(1)

export const PhishingScenarioSchema = z.object({
  id: nonEmptyString,
  type: z.literal('phishing'),
  title: nonEmptyString,
  sender: nonEmptyString,
  channel: z.enum(['sms', 'email']),
  message: nonEmptyString,
  linkText: nonEmptyString,
  options: z
    .array(
      z.object({
        text: nonEmptyString,
        isCorrect: z.boolean(),
        explanation: nonEmptyString,
      }),
    )
    .min(2)
    .max(6),
  tips: z.array(nonEmptyString).min(1),
})

export const FakeWebsiteScenarioSchema = z.object({
  id: nonEmptyString,
  type: z.literal('fake-website'),
  title: nonEmptyString,
  url: nonEmptyString,
  hasHttps: z.boolean(),
  pageTitle: nonEmptyString,
  elements: z
    .array(
      z.object({
        id: nonEmptyString,
        label: nonEmptyString,
        content: nonEmptyString,
        isSuspicious: z.boolean(),
        explanation: nonEmptyString,
      }),
    )
    .min(1),
  tips: z.array(nonEmptyString).min(1),
})

const ScamCallReplySchema = z.object({
  text: nonEmptyString,
  nextNodeId: nonEmptyString,
  isSafe: z.boolean(),
  explanation: nonEmptyString,
})

const ScamCallNodeSchema = z.object({
  id: nonEmptyString,
  scammerText: nonEmptyString,
  replies: z.array(ScamCallReplySchema),
  outcome: z.enum(['safe', 'scammed']).optional(),
})

export const ScamCallScenarioSchema = z
  .object({
    id: nonEmptyString,
    type: z.literal('scam-call'),
    title: nonEmptyString,
    startNodeId: nonEmptyString,
    nodes: z.array(ScamCallNodeSchema).min(1),
    tips: z.array(nonEmptyString).min(1),
  })
  .superRefine((scenario, ctx) => {
    const ids = new Set(scenario.nodes.map((n) => n.id))
    if (!ids.has(scenario.startNodeId)) {
      ctx.addIssue({
        code: 'custom',
        path: ['startNodeId'],
        message: `startNodeId "${scenario.startNodeId}" not found in nodes`,
      })
    }
    scenario.nodes.forEach((node, idx) => {
      if (node.replies.length === 0 && !node.outcome) {
        ctx.addIssue({
          code: 'custom',
          path: ['nodes', idx, 'outcome'],
          message: `Terminal node "${node.id}" must declare an outcome`,
        })
      }
      node.replies.forEach((reply, rIdx) => {
        if (!ids.has(reply.nextNodeId)) {
          ctx.addIssue({
            code: 'custom',
            path: ['nodes', idx, 'replies', rIdx, 'nextNodeId'],
            message: `Unknown nextNodeId "${reply.nextNodeId}"`,
          })
        }
      })
    })
  })

export const ScenarioSchema = z.discriminatedUnion('type', [
  PhishingScenarioSchema,
  FakeWebsiteScenarioSchema,
  ScamCallScenarioSchema,
])

export const AnswerSchema = z.object({
  scenarioId: z.string().min(1).max(100),
  optionIndex: z.number().int().min(0).max(9).optional(),
  flaggedIds: z.array(z.string().min(1).max(60)).max(30).optional(),
  replyPath: z.array(z.number().int().min(0).max(5)).max(20).optional(),
})

export const AttemptRequestSchema = z.object({
  simulationId: ActiveSimulationIdSchema,
  locale: LocaleSchema.default('en'),
  answers: z.array(AnswerSchema).min(1).max(10),
})

export const ImportProgressEntrySchema = z.object({
  score: z.number().int().min(0).max(30),
  maxScore: z.number().int().min(10).max(30).default(30),
  completedAt: z.string().optional(),
})

export const ImportProgressRequestSchema = z.object({
  entries: z.partialRecord(ActiveSimulationIdSchema, ImportProgressEntrySchema),
})

export const ProfileUpdateSchema = z
  .object({
    display_name: z.string().trim().min(1).max(40).optional(),
    locale: LocaleSchema.optional(),
  })
  .refine((data) => data.display_name !== undefined || data.locale !== undefined, {
    message: 'Provide at least display_name or locale',
  })
