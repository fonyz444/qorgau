import crypto from 'node:crypto'
import { ZodError } from 'zod'
import { GradingError } from '../../src/lib/grading.js'
import { AuthError } from './auth.js'

export class HttpError extends Error {
  constructor(status, code, message = code, details) {
    super(message)
    this.name = 'HttpError'
    this.status = status
    this.code = code
    this.details = details
  }
}

export function json(status, body, extraHeaders = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...extraHeaders,
    },
  })
}

export async function parseJsonBody(request) {
  const contentType = request.headers.get('content-type') || ''
  if (!contentType.toLowerCase().includes('application/json')) {
    throw new HttpError(415, 'unsupported_media_type', 'Expected Content-Type: application/json')
  }
  try {
    return await request.json()
  } catch {
    throw new HttpError(400, 'invalid_json', 'Malformed JSON request body')
  }
}

export async function handle(request, fn) {
  const requestId = request.headers.get('x-vercel-id') || crypto.randomUUID()
  try {
    return await fn(requestId)
  } catch (err) {
    if (err instanceof ZodError) {
      return json(400, {
        error: 'validation_error',
        issues: err.issues.map((issue) => ({
          path: issue.path.join('.'),
          message: issue.message,
        })),
        requestId,
      })
    }
    if (err instanceof AuthError) {
      return json(err.status || 401, { error: err.code, message: err.message, requestId })
    }
    if (err instanceof GradingError) {
      return json(422, { error: err.code, message: err.message, requestId })
    }
    if (err instanceof HttpError) {
      return json(err.status, {
        error: err.code,
        message: err.message,
        ...(err.details ? { details: err.details } : {}),
        requestId,
      })
    }

    console.error(`[api:${requestId}]`, err)
    return json(500, { error: 'internal_error', message: 'Internal server error', requestId })
  }
}
