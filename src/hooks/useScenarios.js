import { useEffect, useState } from 'react'
import { apiFetch } from '../lib/api.js'
import { getScenariosByType } from '../lib/scenarios.js'

const scenarioCache = new Map()

/**
 * Loads published scenarios for a simulation from /api/scenarios.
 * Falls back gracefully to the bundled scenarios.json if the API is unreachable.
 */
export function useScenarios(simulationId, locale = 'kk') {
  const cacheKey = simulationId ? `${simulationId}:${locale}` : ''
  const cached = cacheKey ? scenarioCache.get(cacheKey) : null

  const [fetched, setFetched] = useState({ key: '', scenarios: [], isOfflineFallback: false })

  useEffect(() => {
    if (!simulationId || scenarioCache.has(cacheKey)) return undefined

    let cancelled = false

    apiFetch(`/api/scenarios?simulation=${encodeURIComponent(simulationId)}&locale=${encodeURIComponent(locale)}`, {
      token: null,
      timeoutMs: 6000,
    })
      .then((data) => {
        if (cancelled) return
        if (Array.isArray(data?.scenarios) && data.scenarios.length > 0) {
          scenarioCache.set(cacheKey, data.scenarios)
          setFetched({ key: cacheKey, scenarios: data.scenarios, isOfflineFallback: false })
        } else {
          setFetched({ key: cacheKey, scenarios: getScenariosByType(simulationId, locale), isOfflineFallback: true })
        }
      })
      .catch(() => {
        if (cancelled) return
        setFetched({ key: cacheKey, scenarios: getScenariosByType(simulationId, locale), isOfflineFallback: true })
      })

    return () => {
      cancelled = true
    }
  }, [simulationId, locale, cacheKey])

  if (cached) {
    return { scenarios: cached, loading: false, isOfflineFallback: false }
  }
  if (fetched.key === cacheKey) {
    return { scenarios: fetched.scenarios, loading: false, isOfflineFallback: fetched.isOfflineFallback }
  }
  return { scenarios: [], loading: Boolean(simulationId), isOfflineFallback: false }
}
