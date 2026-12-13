import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { clearPendingAttempts, loadPendingAttempts, queuePendingAttempt } from './storage.js'

describe('storage.js', () => {
  const store = new Map()

  beforeEach(() => {
    store.clear()
    globalThis.window = {
      localStorage: {
        getItem: (k) => (store.has(k) ? store.get(k) : null),
        setItem: (k, v) => store.set(k, String(v)),
        removeItem: (k) => store.delete(k),
      },
    }
  })

  afterEach(() => {
    delete globalThis.window
  })

  it('filters invalid simulation ids from queued offline attempts', () => {
    store.set(
      'qorgau.pending.v1',
      JSON.stringify([
        { simulationId: 'phishing', locale: 'kk', answers: [] },
        { simulationId: 'deepfakes', locale: 'kk', answers: [] },
      ]),
    )

    expect(loadPendingAttempts()).toEqual([{ simulationId: 'phishing', locale: 'kk', answers: [] }])
  })

  it('queues, deduplicates by simulationId, and clears pending attempts', () => {
    expect(queuePendingAttempt({ simulationId: 'phishing', locale: 'kk', answers: [{ scenarioId: 'a' }] })).toBe(true)
    expect(queuePendingAttempt({ simulationId: 'phishing', locale: 'ru', answers: [{ scenarioId: 'b' }] })).toBe(true)
    expect(loadPendingAttempts()).toEqual([{ simulationId: 'phishing', locale: 'ru', answers: [{ scenarioId: 'b' }] }])
    expect(clearPendingAttempts()).toBe(true)
    expect(loadPendingAttempts()).toEqual([])
  })
})
