import { z } from 'zod'
import { LocaleSchema, ScenarioSchema } from '../../../src/lib/schemas.js'

export const UuidSchema = z.string().uuid()
export const SlugIdSchema = z
  .string()
  .trim()
  .min(2)
  .max(80)
  .regex(/^[a-z0-9][a-z0-9-_]*$/, 'Identifier must be lowercase alphanumeric with hyphens or underscores')

export const AdminRoleSchema = z.enum(['super_admin', 'admin', 'moderator'])
export const ScenarioStatusSchema = z.enum(['draft', 'published', 'archived'])
export const ScenarioSourceSchema = z.enum(['curated', 'ai_generated'])

export const PaginationQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).max(500).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  })
  .strict()

export const UsersQuerySchema = PaginationQuerySchema.extend({
  q: z.string().trim().max(100).optional().default(''),
  status: z.enum(['all', 'active', 'blocked']).optional().default('all'),
  role: z.enum(['all', 'user', 'moderator', 'admin', 'super_admin']).optional().default('all'),
}).strict()

export const BlockUserSchema = z
  .object({
    reason: z.string().trim().min(3).max(300),
  })
  .strict()

export const AssignRoleSchema = z
  .object({
    role: AdminRoleSchema,
  })
  .strict()

export const SimulationCreateSchema = z
  .object({
    id: SlugIdSchema,
    icon: z.string().trim().min(1).max(40),
    enabled: z.boolean().default(true),
    sort_order: z.number().int().min(0).max(1000).default(0),
  })
  .strict()

export const SimulationUpdateSchema = z
  .object({
    icon: z.string().trim().min(1).max(40).optional(),
    enabled: z.boolean().optional(),
    sort_order: z.number().int().min(0).max(1000).optional(),
  })
  .strict()
  .refine((v) => v.icon !== undefined || v.enabled !== undefined || v.sort_order !== undefined, {
    message: 'Provide at least one field to update',
  })

const LocalizedScenarioContentSchema = z
  .object({
    en: ScenarioSchema,
    kk: ScenarioSchema.optional(),
    ru: ScenarioSchema.optional(),
  })
  .strict()

export const ScenariosQuerySchema = PaginationQuerySchema.extend({
  simulationId: z.string().trim().max(80).optional().default(''),
  status: z.enum(['all', 'draft', 'published', 'archived']).optional().default('all'),
  source: z.enum(['all', 'curated', 'ai_generated']).optional().default('all'),
  q: z.string().trim().max(100).optional().default(''),
}).strict()

export const ScenarioCreateSchema = z
  .object({
    id: SlugIdSchema,
    simulation_id: SlugIdSchema,
    source: ScenarioSourceSchema.default('curated'),
    status: ScenarioStatusSchema.default('draft'),
    sort_order: z.number().int().min(0).max(1000).default(0),
    content: LocalizedScenarioContentSchema,
  })
  .strict()

export const ScenarioUpdateSchema = z
  .object({
    simulation_id: SlugIdSchema.optional(),
    status: ScenarioStatusSchema.optional(),
    sort_order: z.number().int().min(0).max(1000).optional(),
    content: LocalizedScenarioContentSchema.optional(),
  })
  .strict()
  .refine(
    (v) =>
      v.simulation_id !== undefined ||
      v.status !== undefined ||
      v.sort_order !== undefined ||
      v.content !== undefined,
    { message: 'Provide at least one field to update' },
  )

const IsoDateTimeOptional = z
  .string()
  .trim()
  .optional()
  .refine((v) => !v || Number.isFinite(Date.parse(v)), 'Invalid ISO timestamp')

export const LogsQuerySchema = PaginationQuerySchema.extend({
  locale: z.enum(['all', 'kk', 'ru', 'en']).optional().default('all'),
  verdict: z.enum(['all', 'safe', 'suspicious', 'scam']).optional().default('all'),
  status: z.enum(['all', 'ongoing', 'safe', 'scammed']).optional().default('all'),
  personaId: z.string().trim().max(60).optional().default(''),
  feature: z.enum(['all', 'scam_call', 'check_scam', 'generate_scenario', 'tts']).optional().default('all'),
  action: z.string().trim().max(80).optional().default(''),
  from: IsoDateTimeOptional,
  to: IsoDateTimeOptional,
}).strict()

export const StatsFilterQuerySchema = z
  .object({
    period: z.enum(['7d', '30d', '90d', 'all', 'custom']).optional().default('30d'),
    from: IsoDateTimeOptional,
    to: IsoDateTimeOptional,
    locale: z.enum(['all', 'kk', 'ru', 'en']).optional().default('all'),
    simulationId: z.enum(['all', 'phishing', 'fake-website', 'scam-call']).optional().default('all'),
  })
  .strict()
  .superRefine((val, ctx) => {
    if (val.period === 'custom') {
      if (!val.from || !val.to) {
        ctx.addIssue({
          code: 'custom',
          path: ['from'],
          message: 'Custom period requires both from and to ISO dates',
        })
      } else if (Date.parse(val.from) > Date.parse(val.to)) {
        ctx.addIssue({
          code: 'custom',
          path: ['to'],
          message: 'End date must be after start date',
        })
      }
    }
  })

export const StatsSectionSchema = z.enum([
  'all',
  'funnel',
  'scores',
  'scenario_errors',
  'missed_signs',
  'ai_calls',
  'scanner',
  'skill_retention',
])

export const StatsExportQuerySchema = z
  .object({
    format: z.enum(['csv']).optional().default('csv'),
    section: StatsSectionSchema.optional().default('all'),
    period: z.enum(['7d', '30d', '90d', 'all', 'custom']).optional().default('30d'),
    from: IsoDateTimeOptional,
    to: IsoDateTimeOptional,
    locale: z.enum(['all', 'kk', 'ru', 'en']).optional().default('all'),
    simulationId: z.enum(['all', 'phishing', 'fake-website', 'scam-call']).optional().default('all'),
  })
  .strict()
  .superRefine((val, ctx) => {
    if (val.period === 'custom') {
      if (!val.from || !val.to) {
        ctx.addIssue({
          code: 'custom',
          path: ['from'],
          message: 'Custom period requires both from and to ISO dates',
        })
      } else if (Date.parse(val.from) > Date.parse(val.to)) {
        ctx.addIssue({
          code: 'custom',
          path: ['to'],
          message: 'End date must be after start date',
        })
      }
    }
  })

export const StatsExportPngSchema = z
  .object({
    format: z.literal('png'),
    section: StatsSectionSchema.default('all'),
    chartId: z.string().trim().min(1).max(60),
    period: z.enum(['7d', '30d', '90d', 'all', 'custom']).default('30d'),
    from: IsoDateTimeOptional,
    to: IsoDateTimeOptional,
    locale: z.enum(['all', 'kk', 'ru', 'en']).default('all'),
    simulationId: z.enum(['all', 'phishing', 'fake-website', 'scam-call']).default('all'),
  })
  .strict()

export function parseQuery(request, schema) {
  const url = new URL(request.url)
  const raw = {}
  for (const [k, v] of url.searchParams.entries()) {
    if (k === '__route') continue
    raw[k] = v
  }
  return schema.parse(raw)
}

export { LocaleSchema }
