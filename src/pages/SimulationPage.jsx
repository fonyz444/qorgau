import { useState } from 'react'
import { useParams } from 'react-router-dom'
import ScenarioShell from '../components/simulation/ScenarioShell.jsx'
import ResultScreen from '../components/simulation/ResultScreen.jsx'
import { RENDERERS } from '../components/simulation/renderers.js'
import NotFoundPage from './NotFoundPage.jsx'
import { useProgress } from '../context/ProgressContext.jsx'
import { getSimulation } from '../lib/simulations.js'
import { getScenariosByType } from '../lib/scenarios.js'
import { MAX_SIMULATION_SCORE } from '../lib/scoring.js'
import { t } from '../i18n/index.js'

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
  const scenarios = getScenariosByType(simulation.id)
  const title = t(`simulations.${simulation.id}.title`)

  function handleFinish(finalResults) {
    const score = finalResults.reduce((sum, item) => sum + item.points, 0)
    saveResult(simulation.id, score, MAX_SIMULATION_SCORE)
    setResults(finalResults)
    window.scrollTo(0, 0)
  }

  function restart() {
    setResults(null)
    setRun((r) => r + 1)
    window.scrollTo(0, 0)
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
    <ScenarioShell
      key={run}
      simulationTitle={title}
      scenarios={scenarios}
      Renderer={RENDERERS[simulation.id]}
      onFinish={handleFinish}
    />
  )
}
