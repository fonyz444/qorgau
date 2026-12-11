import { t } from '../../i18n/index.js'

/**
 * "Scenario 2 of 3" + running score + a segmented step bar.
 * Finished steps are green (correct) or red (incorrect), the current step is blue.
 */
export default function ProgressIndicator({ current, total, results, score, maxScore }) {
  return (
    <div className="rounded-xl border border-hairline-strong bg-surface-card px-4 py-3.5 sm:px-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 font-mono text-xs uppercase tracking-[0.04em] sm:text-sm">
        <p className="text-ink">{t('shell.scenarioOf', { current: current + 1, total })}</p>
        <p className="text-mute">{t('shell.score', { score, max: maxScore })}</p>
      </div>
      <ol className="mt-2.5 flex gap-2" aria-label={t('shell.progressLabel')}>
        {Array.from({ length: total }, (_, i) => {
          const result = results[i]
          let color = 'bg-surface-elevated'
          let label = t('shell.stepUpcoming', { number: i + 1 })
          if (result) {
            const correct = result.points > 0
            color = correct ? 'bg-safe' : 'bg-signal'
            label = t(correct ? 'shell.stepCorrect' : 'shell.stepIncorrect', { number: i + 1 })
          } else if (i === current) {
            color = 'bg-ink'
            label = t('shell.stepCurrent', { number: i + 1 })
          }
          return (
            <li key={i} className={`h-1.5 flex-1 rounded-full transition-colors duration-300 ${color}`}>
              <span className="sr-only">{label}</span>
            </li>
          )
        })}
      </ol>
    </div>
  )
}
