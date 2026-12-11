import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { clearProgress, loadProgress, saveProgress } from './storage.js'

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

  it('sanitizes corrupt and out-of-range entries', () => {
    store.set(
      'qorgau.progress.v1',
      JSON.stringify({
        phishing: { score: 999, maxScore: 30, completedAt: '2026-01-01T00:00:00Z' },
        deepfakes: { score: 30, maxScore: 30 }, // disabled simulation id
        'scam-call': { score: 'bad' },
      }),
    )

    const loaded = loadProgress()
    expect(loaded).toEqual({
      phishing: { score: 30, maxScore: 30, completedAt: '2026-01-01T00:00:00Z' },
    })
  })

  it('saves and clears progress safely', () => {
    const sample = { phishing: { score: 20, maxScore: 30, completedAt: '2026-12-11T00:00:00Z' } }
    expect(saveProgress(sample)).toBe(true)
    expect(loadProgress()).toEqual(sample)
    expect(clearProgress()).toBe(true)
    expect(loadProgress()).toEqual({})
  })
})
