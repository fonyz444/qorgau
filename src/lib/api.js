import { supabase } from './supabaseClient.js'

export class ApiError extends Error {
  constructor(status, code, message = code) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
  }
}

/**
 * Wrapper around fetch for /api/* routes.
 * Automatically attaches the active Supabase access token when available.
 */
export async function apiFetch(path, { method = 'GET', body, token, timeoutMs = 10000 } = {}) {
  const headers = { Accept: 'application/json' }

  let accessToken = token
  if (accessToken === undefined && supabase) {
    const { data } = await supabase.auth.getSession()
    accessToken = data?.session?.access_token ?? null
  }
  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`
  }

  let payload
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json'
    payload = JSON.stringify(body)
  }

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)

  try {
    const res = await fetch(path, {
      method,
      headers,
      body: payload,
      signal: controller.signal,
    })

    const text = await res.text()
    let data = null
    if (text) {
      try {
        data = JSON.parse(text)
      } catch {
        data = null
      }
    }

    if (!res.ok) {
      throw new ApiError(
        res.status,
        data?.error || 'request_failed',
        data?.message || `Request failed with status ${res.status}`,
      )
    }

    return data
  } catch (err) {
    if (err instanceof ApiError) throw err
    if (err?.name === 'AbortError') {
      throw new ApiError(408, 'timeout', 'Request timed out')
    }
    throw new ApiError(0, 'network_error', err?.message || 'Network error')
  } finally {
    clearTimeout(timer)
  }
}
