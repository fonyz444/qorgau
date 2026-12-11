import { describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import { GradingError } from '../../src/lib/grading.js'
import { AuthError } from './auth.js'
import { handle, HttpError, json } from './http.js'

function mockReq() {
  return new Request('https://example.com/api/test', {
    headers: { 'x-vercel-id': 'test-req-1' },
  })
}

describe('api/_lib/http handle()', () => {
  it('maps ZodError to 400', async () => {
    const res = await handle(mockReq(), () => {
      z.object({ name: z.string() }).parse({})
    })
    expect(res.status).toBe(400)
    const body = await res.json()
    expect(body.error).toBe('validation_error')
  })

  it('maps AuthError to 401', async () => {
    const res = await handle(mockReq(), () => {
      throw new AuthError('missing_token')
    })
    expect(res.status).toBe(401)
  })

  it('maps GradingError to 422', async () => {
    const res = await handle(mockReq(), () => {
      throw new GradingError('unfinished_call')
    })
    expect(res.status).toBe(422)
  })

  it('maps HttpError to its status', async () => {
    const res = await handle(mockReq(), () => {
      throw new HttpError(415, 'unsupported_media_type')
    })
    expect(res.status).toBe(415)
  })

  it('maps unexpected errors to 500 without leaking internals', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const res = await handle(mockReq(), () => {
      throw new Error('secret db password')
    })
    expect(res.status).toBe(500)
    const body = await res.json()
    expect(body.message).toBe('Internal server error')
    expect(spy).toHaveBeenCalled()
    spy.mockRestore()
  })

  it('returns success responses untouched', async () => {
    const res = await handle(mockReq(), () => json(200, { ok: true }))
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ok: true })
  })
})
