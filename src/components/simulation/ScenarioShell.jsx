import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import Button from '../ui/Button.jsx'
import Icon from '../Icon.jsx'
import FeedbackBanner from './FeedbackBanner.jsx'
import ProgressIndicator from './ProgressIndicator.jsx'
import { POINTS_PER_SCENARIO } from '../../lib/scoring.js'
import { t } from '../../i18n/index.js'

/**
 * Shared shell for every simulation.
 * Plays the scenarios one by one, shows progress, instant feedback and "Next",
 * and collects per-scenario results.
 *
 * Renderer contract: <Renderer scenario onAnswer /> calls
 *   onAnswer({ points: 0 | 10, feedback?: string, mistakes?: string[] })
 * exactly once, when the user's answer for the scenario is final.
 * The shell ignores any further calls for the same scenario.
 */
export default function ScenarioShell({ simulationTitle, scenarios, Renderer, onFinish }) {
  const [index, setIndex] = useState(0)
  const [results, setResults] = useState([])
  const bannerRef = useRef(null)
  const headingRef = useRef(null)
  const isFirstScenario = useRef(true)
  const startedAtRef = useRef(null)

  useEffect(() => {
    startedAtRef.current = Date.now()
  }, [])

  const scenario = scenarios[index]
  const currentResult = results[index] ?? null
  const isLast = index === scenarios.length - 1
  const score = results.reduce((sum, r) => sum + r.points, 0)
  const maxScore = scenarios.length * POINTS_PER_SCENARIO

  const handleAnswer = useCallback(
    ({ points, feedback = '', mistakes = [], answer = null }) => {
      setResults((prev) => {
        if (prev.length > index) return prev // already answered
        return [...prev, { scenarioId: scenario.id, title: scenario.title, points, feedback, mistakes, answer }]
      })
    },
    [index, scenario],
  )

  // Move focus to the feedback banner as soon as it appears.
  useEffect(() => {
    if (currentResult) bannerRef.current?.focus()
  }, [currentResult])

  // When moving to the next scenario, scroll to top and focus its heading (not on first load).
  useEffect(() => {
    if (isFirstScenario.current) {
      isFirstScenario.current = false
      return
    }
    window.scrollTo({ top: 0, behavior: 'smooth' })
    headingRef.current?.focus({ preventScroll: true })
  }, [index])

  function handleNext() {
    if (!currentResult) return
    if (isLast) {
      const durationMs = startedAtRef.current ? Date.now() - startedAtRef.current : undefined
      onFinish(results, { durationMs })
    } else {
      setIndex((i) => i + 1)
    }
  }

  return (
    <div className="space-y-7">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            to="/simulations"
            className="inline-flex items-center gap-1.5 rounded-md font-mono text-xs uppercase tracking-[0.04em] text-mute transition-colors hover:text-ink"
          >
            <Icon name="arrowLeft" className="size-4" />
            {t('shell.allSimulations')}
          </Link>
          <span className="inline-flex items-center rounded-full border border-hairline-strong bg-surface-elevated px-3 py-1 font-mono text-xs uppercase tracking-[0.04em] text-mute">
            {t('shell.simulatedScenario')}
          </span>
        </div>
        <h1 className="mt-4 font-display text-4xl font-normal leading-none tracking-[-0.01em] text-ink sm:text-5xl">
          {simulationTitle}
        </h1>
      </div>

      <ProgressIndicator
        current={index}
        total={scenarios.length}
        results={results}
        score={score}
        maxScore={maxScore}
      />

      <section aria-labelledby="scenario-title" className="space-y-6">
        <h2
          id="scenario-title"
          ref={headingRef}
          tabIndex={-1}
          className="rounded-lg font-display text-2xl font-normal leading-tight tracking-[-0.01em] text-ink focus:outline-none sm:text-3xl"
        >
          {scenario.title}
        </h2>

        <Renderer key={scenario.id} scenario={scenario} onAnswer={handleAnswer} />

        {currentResult && (
          <div className="space-y-4">
            <FeedbackBanner ref={bannerRef} points={currentResult.points} message={currentResult.feedback} />
            <div className="flex justify-end">
              <Button onClick={handleNext} className="w-full sm:w-auto">
                {isLast ? t('shell.seeResults') : t('shell.next')}
                <Icon name="arrowRight" className="size-4" />
              </Button>
            </div>
          </div>
        )}
      </section>
    </div>
  )
}
