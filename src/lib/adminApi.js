import { ApiError, apiFetch } from './api.js'
import { supabase } from './supabaseClient.js'

function buildQueryString(params = {}) {
  const sp = new URLSearchParams()
  for (const [key, val] of Object.entries(params)) {
    if (val === undefined || val === null || val === '') continue
    sp.set(key, String(val))
  }
  const qs = sp.toString()
  return qs ? `?${qs}` : ''
}

export const adminApi = {
  me: () => apiFetch('/api/admin/me'),

  // Users
  listUsers: (params) => apiFetch(`/api/admin/users${buildQueryString(params)}`),
  getUser: (id) => apiFetch(`/api/admin/users/${encodeURIComponent(id)}`),
  blockUser: (id, reason) =>
    apiFetch(`/api/admin/users/${encodeURIComponent(id)}/block`, {
      method: 'POST',
      body: { reason },
    }),
  unblockUser: (id) =>
    apiFetch(`/api/admin/users/${encodeURIComponent(id)}/unblock`, {
      method: 'POST',
    }),

  // Roles
  listRoles: () => apiFetch('/api/admin/roles'),
  assignRole: (userId, role) =>
    apiFetch(`/api/admin/roles/${encodeURIComponent(userId)}`, {
      method: 'PUT',
      body: { role },
    }),
  revokeRole: (userId) =>
    apiFetch(`/api/admin/roles/${encodeURIComponent(userId)}`, {
      method: 'DELETE',
    }),

  // Content CRUD & moderation
  listSimulations: () => apiFetch('/api/admin/simulations'),
  createSimulation: (body) =>
    apiFetch('/api/admin/simulations', {
      method: 'POST',
      body,
    }),
  updateSimulation: (id, body) =>
    apiFetch(`/api/admin/simulations/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body,
    }),
  deleteSimulation: (id) =>
    apiFetch(`/api/admin/simulations/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  listScenarios: (params) => apiFetch(`/api/admin/scenarios${buildQueryString(params)}`),
  createScenario: (body) =>
    apiFetch('/api/admin/scenarios', {
      method: 'POST',
      body,
    }),
  updateScenario: (id, body) =>
    apiFetch(`/api/admin/scenarios/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body,
    }),
  deleteScenario: (id) =>
    apiFetch(`/api/admin/scenarios/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  // Logs
  listScamChecks: (params) => apiFetch(`/api/admin/logs/scam-checks${buildQueryString(params)}`),
  listAiCalls: (params) => apiFetch(`/api/admin/logs/ai-calls${buildQueryString(params)}`),
  listAiUsage: (params) => apiFetch(`/api/admin/logs/ai-usage${buildQueryString(params)}`),
  listAuditLog: (params) => apiFetch(`/api/admin/logs/audit${buildQueryString(params)}`),

  // Analytics stats (aggregates only, k >= 5)
  getStatsOverview: (params) => apiFetch(`/api/admin/stats/overview${buildQueryString(params)}`, { timeoutMs: 20000 }),
  getStatsMetric: (metric, params) =>
    apiFetch(`/api/admin/stats/${encodeURIComponent(metric)}${buildQueryString(params)}`, { timeoutMs: 15000 }),

  authorizePngExport: (body) =>
    apiFetch('/api/admin/stats/export', {
      method: 'POST',
      body,
    }),

  async downloadStatsCsv(params = {}) {
    const headers = { Accept: 'text/csv' }
    if (supabase) {
      const { data } = await supabase.auth.getSession()
      const token = data?.session?.access_token
      if (token) headers.Authorization = `Bearer ${token}`
    }

    const res = await fetch(`/api/admin/stats/export${buildQueryString({ format: 'csv', ...params })}`, {
      method: 'GET',
      headers,
    })

    if (!res.ok) {
      let errBody
      try {
        errBody = await res.json()
      } catch {
        errBody = null
      }
      throw new ApiError(res.status, errBody?.error || 'export_failed', errBody?.message || 'CSV export failed')
    }

    const blob = await res.blob()
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `qorgau-analytics-${params.section || 'all'}-${params.period || '30d'}.csv`
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
  },
}
