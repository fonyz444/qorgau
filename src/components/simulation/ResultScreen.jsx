import { useEffect, useRef } from 'react'
import Button from '../ui/Button.jsx'
import Icon from '../Icon.jsx'
import { MAX_SIMULATION_SCORE } from '../../lib/scoring.js'
import { t } from '../../i18n/index.js'

/**
 * Shown after completing all 3 scenarios of a simulation.
 * Displays score out of 30, review of mistakes, and 3 short protection tips.
 */
export default function ResultScreen({ simulationTitle, scenarios, results, onReplay }) {
  const headingRef = useRef(null)
  const score = results.reduce((sum, item) => sum + item.points, 0)
  const maxScore = MAX_SIMULATION_SCORE
  const percent = Math.round((score / maxScore) * 100)

  const scenariosWithMistakes = results.filter((item) => item.mistakes && item.mistakes.length > 0)
  // One concise protection tip from each of the 3 scenarios (3 total).
  const tips = scenarios.slice(0, 3).map((scenario) => scenario.tips[0]).filter(Boolean)

  useEffect(() => {
    headingRef.current?.focus()
  }, [])

  const tone =
    score === maxScore
      ? {
          card: 'border-safe/50 bg-surface-card',
          scoreColor: 'text-safe',
          bar: 'bg-safe',
          message: t('resultScreen.messagePerfect'),
        }
      : score >= 20
        ? {
            card: 'border-hairline-strong bg-surface-card',
            scoreColor: 'text-ink',
            bar: 'bg-ink',
            message: t('resultScreen.messageGood'),
          }
        : {
            card: 'border-signal/50 bg-surface-card',
            scoreColor: 'text-signal',
            bar: 'bg-signal',
            message: t('resultScreen.messagePractice'),
          }

  return (
    <div className="motion-safe:animate-fade-in space-y-10">
      {/* Score summary (QORGAU StatCard style) */}
      <section className={`rounded-xl border p-6 sm:p-8 ${tone.card}`}>
        <p className="font-mono text-xs uppercase tracking-[0.06em] text-mute">{simulationTitle}</p>
        <h1
          ref={headingRef}
          tabIndex={-1}
          className="mt-2 rounded-lg font-display text-4xl font-normal leading-none tracking-[-0.01em] text-ink focus:outline-none sm:text-5xl"
        >
          {t('resultScreen.heading')}
        </h1>
        <p className={`mt-5 font-display text-5xl font-normal leading-none tracking-[-0.02em] sm:text-6xl ${tone.scoreColor}`}>
          {t('resultScreen.scoreOutOf', { score, max: maxScore })}
        </p>
        <div
          className="mt-5 h-1.5 w-full max-w-md overflow-hidden rounded-full bg-surface-elevated"
          role="progressbar"
          aria-valuenow={score}
          aria-valuemin={0}
          aria-valuemax={maxScore}
          aria-label={t('resultScreen.scoreProgressLabel')}
        >
          <div className={`h-full rounded-full transition-all duration-500 ${tone.bar}`} style={{ width: `${percent}%` }} />
        </div>
        <p className="mt-5 max-w-2xl text-base leading-relaxed text-body sm:text-lg">{tone.message}</p>
      </section>

      {/* Review of mistakes */}
      <section aria-labelledby="mistakes-heading" className="space-y-4">
        <h2 id="mistakes-heading" className="font-display text-2xl font-normal text-ink sm:text-3xl">
          {t('resultScreen.mistakesHeading')}
        </h2>

        {scenariosWithMistakes.length === 0 ? (
          <div className="flex items-start gap-3 rounded-xl border border-safe/50 bg-safe-tint p-5 text-body">
            <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full border border-safe bg-surface-card text-safe">
              <Icon name="check" className="size-4" />
            </span>
            <p className="text-base font-medium leading-relaxed text-ink sm:text-lg">{t('resultScreen.noMistakes')}</p>
          </div>
        ) : (
          <ul className="space-y-4">
            {scenariosWithMistakes.map((item) => (
              <li
                key={item.scenarioId}
                className="rounded-xl border border-signal/45 bg-surface-card p-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-display text-xl font-normal text-ink sm:text-2xl">{item.title}</h3>
                  <span className="rounded-full border border-signal/60 bg-signal-tint px-3 py-0.5 font-mono text-xs uppercase tracking-[0.04em] text-signal">
                    {t('resultScreen.scenarioZeroPoints')}
                  </span>
                </div>
                <ul className="mt-4 space-y-2.5 border-t border-hairline pt-4">
                  {item.mistakes.map((mistake, idx) => (
                    <li key={idx} className="flex items-start gap-3 text-base leading-relaxed text-body">
                      <span className="mt-1 flex size-5 shrink-0 items-center justify-center rounded-full border border-signal/60 bg-signal-tint text-signal">
                        <Icon name="close" className="size-3" />
                      </span>
                      <span className="min-w-0">{mistake}</span>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* 3 short protection tips with QORGAU square evidence markers */}
      <section aria-labelledby="tips-heading" className="rounded-xl border border-hairline-strong bg-surface-card p-5 sm:p-7">
        <div className="flex items-center gap-3">
          <Icon name="shield" className="size-5 shrink-0 text-safe" />
          <h2 id="tips-heading" className="font-display text-2xl font-normal text-ink sm:text-3xl">
            {t('resultScreen.tipsHeading')}
          </h2>
        </div>
        <ol className="mt-5 space-y-3.5">
          {tips.map((tip, index) => (
            <li key={tip} className="flex items-start gap-3.5 text-base leading-relaxed text-body sm:text-lg">
              <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center bg-primary font-mono text-xs font-medium text-primary-on">
                {String(index + 1).padStart(2, '0')}
              </span>
              <span className="min-w-0">{tip}</span>
            </li>
          ))}
        </ol>
      </section>

      {/* Next actions — one primary white CTA, secondary ghosts */}
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
        <Button onClick={onReplay}>{t('resultScreen.replay')}</Button>
        <Button to="/simulations" variant="secondary">
          {t('resultScreen.allSimulations')}
        </Button>
        <Button to="/progress" variant="secondary">
          {t('resultScreen.viewProgress')}
        </Button>
      </div>
    </div>
  )
}
