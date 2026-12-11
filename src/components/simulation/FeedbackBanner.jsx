import { forwardRef } from 'react'
import Icon from '../Icon.jsx'
import { t } from '../../i18n/index.js'

/**
 * Instant feedback banner: green for correct, red for incorrect, with a fade-in.
 * It receives focus when it appears so keyboard and screen-reader users hear it.
 */
const FeedbackBanner = forwardRef(function FeedbackBanner({ points, message }, ref) {
  const correct = points > 0

  return (
    <div
      ref={ref}
      role="status"
      aria-live="polite"
      tabIndex={-1}
      className={`motion-safe:animate-fade-in flex gap-3.5 rounded-xl border border-l-4 p-4 sm:p-5 ${
        correct
          ? 'border-safe/50 border-l-safe bg-safe-tint text-body'
          : 'border-signal/50 border-l-signal bg-signal-tint text-body'
      }`}
    >
      <span
        className={`flex size-8 shrink-0 items-center justify-center rounded-full border ${
          correct ? 'border-safe bg-surface-card text-safe' : 'border-signal bg-surface-card text-signal'
        }`}
      >
        <Icon name={correct ? 'check' : 'close'} className="size-4" />
      </span>
      <div className="min-w-0">
        <p className={`text-lg font-medium ${correct ? 'text-safe' : 'text-signal'}`}>
          {t(correct ? 'shell.correct' : 'shell.incorrect')}
          <span className="ml-2.5 font-mono text-xs uppercase tracking-[0.04em] text-ink">
            {correct ? t('shell.pointsEarned', { points }) : t('shell.noPoints')}
          </span>
        </p>
        {message && <p className="mt-1.5 text-base leading-relaxed text-body">{message}</p>}
      </div>
    </div>
  )
})

export default FeedbackBanner
