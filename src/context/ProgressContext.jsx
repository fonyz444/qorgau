import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { apiFetch } from '../lib/api.js'
import { MAX_SIMULATION_SCORE, MAX_TOTAL_SCORE } from '../lib/scoring.js'
import { ACTIVE_SIMULATIONS } from '../lib/simulations.js'
import { clearPendingAttempts, loadPendingAttempts, queuePendingAttempt } from '../lib/storage.js'
import { useAuth } from './AuthContext.jsx'
import { useLocale } from './LocaleContext.jsx'

const ProgressContext = createContext(null)
const EMPTY_PROGRESS = {}

/**
 * Holds simulation progress in React state synced with /api/progress and /api/attempts (server-graded).
 * Guest localStorage progress & import are disabled: progress is persisted exclusively for signed-in accounts.
 */
export function ProgressProvider({ children }) {
  const { user, session, loading: authLoading } = useAuth()
  const { locale } = useLocale()
  const [cloudState, setCloudState] = useState({
    userId: null,
    progress: {},
    syncState: 'idle', // 'idle' | 'syncing' | 'error'
  })

  const accessToken = session?.access_token ?? null
  const isSignedIn = Boolean(user && accessToken)

  useEffect(() => {
    if (authLoading || !isSignedIn) return undefined

    let cancelled = false
    const currentUserId = user.id

    async function syncWithServer() {
      try {
        // 1. Flush any attempts queued while offline.
        const pending = loadPendingAttempts()
        if (pending.length > 0) {
          const remaining = []
          for (const attempt of pending) {
            try {
              await apiFetch('/api/attempts', {
                method: 'POST',
                token: accessToken,
                body: attempt,
              })
            } catch {
              remaining.push(attempt)
            }
          }
          clearPendingAttempts()
          for (const item of remaining) queuePendingAttempt(item)
        }

        // 2. Fetch authoritative server progress.
        const cloudData = await apiFetch('/api/progress', { token: accessToken })

        if (!cancelled) {
          setCloudState({
            userId: currentUserId,
            progress: cloudData?.progress ?? {},
            syncState: 'idle',
          })
        }
      } catch {
        if (!cancelled) {
          setCloudState((prev) => ({
            ...prev,
            userId: currentUserId,
            syncState: 'error',
          }))
        }
      }
    }

    syncWithServer()

    return () => {
      cancelled = true
    }
  }, [authLoading, isSignedIn, user, accessToken])

  const activeProgress = isSignedIn
    ? cloudState.userId === user.id
      ? cloudState.progress
      : EMPTY_PROGRESS
    : EMPTY_PROGRESS

  const syncState = isSignedIn
    ? cloudState.userId === user.id
      ? cloudState.syncState
      : 'syncing'
    : 'idle'

  const saveResult = useCallback(
    async (simulationId, score, maxScore = MAX_SIMULATION_SCORE, answers = null, durationMs = undefined) => {
      const completedAt = new Date().toISOString()

      if (!isSignedIn) {
        return
      }

      // Optimistic cloud state update.
      setCloudState((prev) => ({
        ...prev,
        userId: user.id,
        syncState: 'syncing',
        progress: {
          ...prev.progress,
          [simulationId]: { score, maxScore, completedAt },
        },
      }))

      if (!Array.isArray(answers) || answers.length === 0) {
        setCloudState((prev) => ({ ...prev, syncState: 'idle' }))
        return
      }

      const payload = {
        simulationId,
        locale,
        answers,
        ...(typeof durationMs === 'number' && Number.isFinite(durationMs) ? { durationMs } : {}),
      }
      try {
        const saved = await apiFetch('/api/attempts', {
          method: 'POST',
          token: accessToken,
          body: payload,
        })
        setCloudState((prev) => ({
          ...prev,
          userId: user.id,
          syncState: 'idle',
          progress: {
            ...prev.progress,
            [simulationId]: {
              score: typeof saved?.score === 'number' ? saved.score : score,
              maxScore: saved?.maxScore ?? maxScore,
              completedAt: saved?.completedAt ?? completedAt,
            },
          },
        }))
      } catch {
        queuePendingAttempt(payload)
        setCloudState((prev) => ({ ...prev, userId: user.id, syncState: 'error' }))
      }
    },
    [isSignedIn, user, accessToken, locale],
  )

  const resetProgress = useCallback(async () => {
    clearPendingAttempts()

    if (!isSignedIn) return

    setCloudState({
      userId: user.id,
      progress: {},
      syncState: 'syncing',
    })

    try {
      await apiFetch('/api/progress', { method: 'DELETE', token: accessToken })
      setCloudState((prev) => ({ ...prev, syncState: 'idle' }))
    } catch {
      setCloudState((prev) => ({ ...prev, syncState: 'error' }))
    }
  }, [isSignedIn, user, accessToken])

  const value = useMemo(() => {
    const completedCount = ACTIVE_SIMULATIONS.filter((sim) => Boolean(activeProgress[sim.id])).length
    const totalScore = ACTIVE_SIMULATIONS.reduce((sum, sim) => sum + (activeProgress[sim.id]?.score ?? 0), 0)

    return {
      progress: activeProgress,
      saveResult,
      resetProgress,
      totalScore,
      maxTotalScore: MAX_TOTAL_SCORE,
      completedCount,
      totalSimulations: ACTIVE_SIMULATIONS.length,
      syncState,
    }
  }, [activeProgress, saveResult, resetProgress, syncState])

  return <ProgressContext.Provider value={value}>{children}</ProgressContext.Provider>
}

export function useProgress() {
  const ctx = useContext(ProgressContext)
  if (!ctx) throw new Error('useProgress must be used inside ProgressProvider')
  return ctx
}
