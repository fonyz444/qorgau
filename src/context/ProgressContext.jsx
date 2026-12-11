import { createContext, useCallback, useContext, useMemo, useState } from 'react'
import { ACTIVE_SIMULATIONS } from '../lib/simulations.js'
import { MAX_SIMULATION_SCORE, MAX_TOTAL_SCORE } from '../lib/scoring.js'
import { clearProgress, loadProgress, saveProgress } from '../lib/storage.js'

const ProgressContext = createContext(null)

/**
 * Holds simulation progress in React state, backed by localStorage.
 * Replaying a simulation overwrites its previous score.
 */
export function ProgressProvider({ children }) {
  const [progress, setProgress] = useState(() => loadProgress())

  const saveResult = useCallback((simulationId, score, maxScore = MAX_SIMULATION_SCORE) => {
    setProgress((prev) => {
      const next = {
        ...prev,
        [simulationId]: {
          score,
          maxScore,
          completedAt: new Date().toISOString(),
        },
      }
      saveProgress(next)
      return next
    })
  }, [])

  const resetProgress = useCallback(() => {
    clearProgress()
    setProgress({})
  }, [])

  const value = useMemo(() => {
    const completedCount = ACTIVE_SIMULATIONS.filter((sim) => Boolean(progress[sim.id])).length
    const totalScore = ACTIVE_SIMULATIONS.reduce((sum, sim) => sum + (progress[sim.id]?.score ?? 0), 0)

    return {
      progress,
      saveResult,
      resetProgress,
      totalScore,
      maxTotalScore: MAX_TOTAL_SCORE,
      completedCount,
      totalSimulations: ACTIVE_SIMULATIONS.length,
    }
  }, [progress, saveResult, resetProgress])

  return <ProgressContext.Provider value={value}>{children}</ProgressContext.Provider>
}

export function useProgress() {
  const ctx = useContext(ProgressContext)
  if (!ctx) throw new Error('useProgress must be used inside ProgressProvider')
  return ctx
}
