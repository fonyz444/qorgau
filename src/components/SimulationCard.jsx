import { Link } from 'react-router-dom'
import Icon from './Icon.jsx'
import { t } from '../i18n/index.js'

/**
 * Card for one simulation. Active cards are a single link (one tab stop);
 * disabled cards are plain, non-focusable content marked aria-disabled.
 * `footer` is optional extra content (e.g. completion badge and score).
 */
export default function SimulationCard({ simulation, indexLabel, footer, actionLabel, headingLevel = 'h3' }) {
  const Heading = headingLevel
  const title = t(`simulations.${simulation.id}.title`)
  const description = t(`simulations.${simulation.id}.description`)
  const disabled = !simulation.enabled

  const body = (
    <>
      <div>
        <div className="flex items-center justify-between gap-3">
          {indexLabel ? (
            <span className="font-mono text-xs uppercase tracking-[0.04em] text-mute">{indexLabel}</span>
          ) : (
            <span />
          )}
          <span
            className={`flex size-10 shrink-0 items-center justify-center rounded-lg border ${
              disabled
                ? 'border-hairline bg-surface-deep text-mute'
                : 'border-hairline-strong bg-surface-elevated text-ink'
            }`}
          >
            <Icon name={simulation.icon} className="size-5" />
          </span>
        </div>

        <Heading
          className={`mt-4 font-display text-2xl font-normal leading-tight tracking-[-0.01em] sm:text-[26px] ${
            disabled ? 'text-mute' : 'text-ink'
          }`}
        >
          {title}
        </Heading>
        <p className={`mt-2.5 text-sm leading-relaxed sm:text-base ${disabled ? 'text-ash' : 'text-charcoal'}`}>
          {description}
        </p>
      </div>

      {(footer || actionLabel) && (
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-hairline pt-4">
          <div className="flex flex-wrap items-center gap-2.5">{footer}</div>
          {actionLabel && !disabled && (
            <span className="inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-[0.04em] text-ink">
              {actionLabel}
              <Icon name="arrowRight" className="size-4 transition-transform group-hover:translate-x-1" />
            </span>
          )}
        </div>
      )}
    </>
  )

  const cardBase = 'flex h-full flex-col justify-between rounded-xl border p-5 sm:p-6'

  if (disabled) {
    return (
      <div aria-disabled="true" className={`${cardBase} border-dashed border-stone bg-surface-deep/60`}>
        {body}
      </div>
    )
  }

  return (
    <Link
      to={`/simulations/${simulation.id}`}
      className={`group ${cardBase} border-hairline-strong bg-surface-card transition-colors duration-150 hover:border-mute hover:bg-surface-elevated`}
    >
      {body}
    </Link>
  )
}
