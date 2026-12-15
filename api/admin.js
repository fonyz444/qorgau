import { ADMIN_ROLES, requireRole } from './_lib/admin/auth.js'
import {
  createScenario,
  createSimulation,
  deleteScenario,
  deleteSimulation,
  listScenarios,
  listSimulations,
  updateScenario,
  updateSimulation,
} from './_lib/admin/content.js'
import { listAiCallsLog, listAiUsageLog, listAuditLog, listScamChecksLog } from './_lib/admin/logs.js'
import { assignRole, listRoles, revokeRole } from './_lib/admin/roles.js'
import {
  authorizeStatsPngExport,
  exportStatsCsv,
  getStatsAiCalls,
  getStatsFunnel,
  getStatsMissedSigns,
  getStatsOverview,
  getStatsScanner,
  getStatsScenarioErrors,
  getStatsScores,
  getStatsSkillRetention,
} from './_lib/admin/stats.js'
import { blockUser, getUserDetail, listUsers, unblockUser } from './_lib/admin/users.js'
import { handle, HttpError, json } from './_lib/http.js'
import { enforceAdminRateLimit } from './_lib/rateLimit.js'

const SAFE_ROUTE_PATTERN = /^[a-zA-Z0-9/_-]+$/

async function getAdminMe(request) {
  const actor = await requireRole(request, ADMIN_ROLES)
  await enforceAdminRateLimit(actor.id, 'admin_read')
  return json(200, {
    admin: {
      id: actor.id,
      email: actor.email,
      role: actor.role,
      aal: actor.aal,
      authMethod: actor.authMethod,
      hasMfa: actor.hasMfa,
      requireMfa: actor.requireMfa,
      reauthValidUntil: actor.reauthValidUntil,
    },
  })
}

/**
 * Strict route whitelist for /api/admin/* (single consolidated Vercel Function).
 * Any unknown __route MUST fail closed with 404.
 */
const ROUTE_WHITELIST = [
  { pattern: /^me$/, handlers: { GET: getAdminMe } },

  // Users
  { pattern: /^users$/, handlers: { GET: listUsers } },
  { pattern: /^users\/(?<id>[0-9a-fA-F-]{36})$/, handlers: { GET: getUserDetail } },
  { pattern: /^users\/(?<id>[0-9a-fA-F-]{36})\/block$/, handlers: { POST: blockUser } },
  { pattern: /^users\/(?<id>[0-9a-fA-F-]{36})\/unblock$/, handlers: { POST: unblockUser } },

  // Roles (mutations strictly super_admin + re-auth)
  { pattern: /^roles$/, handlers: { GET: listRoles } },
  { pattern: /^roles\/(?<userId>[0-9a-fA-F-]{36})$/, handlers: { PUT: assignRole, DELETE: revokeRole } },

  // Content CRUD & moderation (moderator create/edit; delete strictly admin/super_admin + re-auth)
  { pattern: /^simulations$/, handlers: { GET: listSimulations, POST: createSimulation } },
  {
    pattern: /^simulations\/(?<id>[a-z0-9][a-z0-9-_]{1,79})$/,
    handlers: { PATCH: updateSimulation, DELETE: deleteSimulation },
  },
  { pattern: /^scenarios$/, handlers: { GET: listScenarios, POST: createScenario } },
  {
    pattern: /^scenarios\/(?<id>[a-z0-9][a-z0-9-_]{1,79})$/,
    handlers: { PATCH: updateScenario, DELETE: deleteScenario },
  },

  // Logs (strictly admin & super_admin)
  { pattern: /^logs\/scam-checks$/, handlers: { GET: listScamChecksLog } },
  { pattern: /^logs\/ai-calls$/, handlers: { GET: listAiCallsLog } },
  { pattern: /^logs\/ai-usage$/, handlers: { GET: listAiUsageLog } },
  { pattern: /^logs\/audit$/, handlers: { GET: listAuditLog } },

  // Analytics dashboard stats (read-only aggregates with k >= 5; moderator, admin, super_admin)
  { pattern: /^stats\/overview$/, handlers: { GET: getStatsOverview } },
  { pattern: /^stats\/funnel$/, handlers: { GET: getStatsFunnel } },
  { pattern: /^stats\/scores$/, handlers: { GET: getStatsScores } },
  { pattern: /^stats\/scenario-errors$/, handlers: { GET: getStatsScenarioErrors } },
  { pattern: /^stats\/missed-signs$/, handlers: { GET: getStatsMissedSigns } },
  { pattern: /^stats\/ai-calls$/, handlers: { GET: getStatsAiCalls } },
  { pattern: /^stats\/scanner$/, handlers: { GET: getStatsScanner } },
  { pattern: /^stats\/skill-retention$/, handlers: { GET: getStatsSkillRetention } },
  { pattern: /^stats\/export$/, handlers: { GET: exportStatsCsv, POST: authorizeStatsPngExport } },
]

export function resolveAdminRoute(request) {
  const url = new URL(request.url)
  const fromQuery = url.searchParams.get('__route')

  let rawRoute = ''
  if (typeof fromQuery === 'string' && fromQuery.length > 0) {
    rawRoute = fromQuery
  } else if (url.pathname.startsWith('/api/admin/')) {
    rawRoute = url.pathname.slice('/api/admin/'.length)
  }

  const normalized = rawRoute.replace(/^\/+|\/+$/g, '')
  if (!normalized || normalized.includes('..') || !SAFE_ROUTE_PATTERN.test(normalized)) {
    return null
  }

  for (const entry of ROUTE_WHITELIST) {
    const match = entry.pattern.exec(normalized)
    if (match) {
      return {
        route: normalized,
        handlers: entry.handlers,
        params: match.groups ?? {},
      }
    }
  }

  return null
}

async function dispatch(request) {
  return handle(request, async (requestId) => {
    const matched = resolveAdminRoute(request)
    if (!matched) {
      throw new HttpError(404, 'not_found', 'Admin route not found')
    }

    const method = (request.method || 'GET').toUpperCase()
    const handler = matched.handlers[method]
    if (!handler) {
      throw new HttpError(405, 'method_not_allowed', `Method ${method} is not allowed on /api/admin/${matched.route}`)
    }

    return handler(request, { params: matched.params, requestId })
  })
}

export const GET = dispatch
export const POST = dispatch
export const PUT = dispatch
export const PATCH = dispatch
export const DELETE = dispatch
