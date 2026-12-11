import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { RENDERERS } from '../components/simulation/renderers.js'
import ResultScreen from '../components/simulation/ResultScreen.jsx'
import ScenarioShell from '../components/simulation/ScenarioShell.jsx'
import { useProgress } from '../context/ProgressContext.jsx'
import { useScenarios } from '../hooks/useScenarios.js'
import { t } from '../i18n/index.js'
import { MAX_SIMULATION_SCORE, POINTS_PER_SCENARIO } from '../lib/scoring.js'
import { getSimulation } from '../lib/simulations.js'
import NotFoundPage from './NotFoundPage.jsx'

export default function SimulationPage() {
  const { id } = useParams()
  const simulation = getSimulation(id)

  if (!simulation) return <NotFoundPage />

  // key={id}: switching to another simulation starts with fresh state.
  return <SimulationRun key={simulation.id} simulation={simulation} />
}

function SimulationRun({ simulation }) {
  const [run, setRun] = useState(0)
  const [results, setResults] = useState(null)
  const { saveResult } = useProgress()
  const { scenarios, loading, isOfflineFallback } = useScenarios(simulation.id)
  const title = t(`simulations.${simulation.id}.title`)

  function handleFinish(finalResults) {
    const score = finalResults.reduce((sum, item) => sum + item.points, 0)
    const maxScore = scenarios.length > 0 ? scenarios.length * POINTS_PER_SCENARIO : MAX_SIMULATION_SCORE
    const answers = finalResults.map((item) => item.answer).filter(Boolean)
    saveResult(simulation.id, score, maxScore, answers)
    setResults(finalResults)
    window.scrollTo(0, 0)
  }

  function restart() {
    setResults(null)
    setRun((r) => r + 1)
    window.scrollTo(0, 0)
  }

  if (loading) {
    return (
      <div className="rounded-xl border border-hairline-strong bg-surface-card p-8 text-center">
        <p className="font-mono text-xs uppercase tracking-[0.05em] text-mute">{t('simulationPage.loading')}</p>
      </div>
    )
  }

  if (results) {
    return (
      <ResultScreen
        simulationTitle={title}
        scenarios={scenarios}
        results={results}
        onReplay={restart}
      />
    )
  }

  return (
    <div className="space-y-4">
      {isOfflineFallback && (
        <p className="rounded-lg border border-hairline-strong bg-surface-elevated px-3.5 py-2 font-mono text-xs uppercase tracking-[0.04em] text-mute">
          {t('simulationPage.offlineNotice')}
        </p>
      )}
      <ScenarioShell
        key={run}
        simulationTitle={title}
        scenarios={scenarios}
        Renderer={RENDERERS[simulation.id]}
        onFinish={handleFinish}
      />
    </div>
  )
}
