import { useState } from 'react'
import Icon from '../Icon.jsx'
import Badge from '../ui/Badge.jsx'
import { scorePhishing } from '../../lib/scoring.js'
import { t } from '../../i18n/index.js'

/**
 * Phishing message simulation renderer.
 * Displays a mock SMS or email (sender, channel, body, non-clickable link preview)
 * and 3 response options. Calling onAnswer locks the choices and highlights the outcome.
 */
export default function PhishingRenderer({ scenario, onAnswer }) {
  const [selectedIndex, setSelectedIndex] = useState(null)
  const answered = selectedIndex !== null
  const isEmail = scenario.channel === 'email'

  function handleSelect(index) {
    if (answered) return
    const option = scenario.options[index]
    const points = scorePhishing(option)
    setSelectedIndex(index)
    onAnswer({
      points,
      feedback: option.explanation,
      mistakes: option.isCorrect
        ? []
        : [t('phishing.mistake', { chosen: option.text, explanation: option.explanation })],
      answer: { scenarioId: scenario.id, optionIndex: index },
    })
  }

  return (
    <div className="space-y-7">
      {/* Simulated message card: SMS phone frame (ScenarioMockup) or forensic email panel */}
      {isEmail ? (
        <div className="overflow-hidden rounded-xl border border-hairline-strong bg-surface-card">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline bg-surface-deep px-4 py-3 sm:px-5">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-hairline-strong bg-surface-elevated text-ink">
                <Icon name="mail" className="size-4" />
              </span>
              <span className="truncate text-base font-medium text-ink">{t('phishing.inbox')}</span>
            </div>
            <Badge variant="info">{t('phishing.emailChannel')}</Badge>
          </div>

          <dl className="space-y-1.5 border-b border-hairline bg-surface-deep/60 px-4 py-3 text-sm sm:px-5 sm:text-base">
            <div className="flex flex-wrap gap-x-2">
              <dt className="font-mono text-xs uppercase tracking-[0.04em] text-mute sm:self-center">
                {t('phishing.from')}:
              </dt>
              <dd className="min-w-0 wrap-anywhere font-mono text-sm text-ink">{scenario.sender}</dd>
            </div>
            <div className="flex flex-wrap gap-x-2">
              <dt className="font-mono text-xs uppercase tracking-[0.04em] text-mute sm:self-center">
                {t('phishing.subject')}:
              </dt>
              <dd className="min-w-0 break-words font-medium text-body">{scenario.title}</dd>
            </div>
          </dl>

          <div className="space-y-5 p-5 sm:p-6">
            <p className="whitespace-pre-line text-base leading-relaxed text-body sm:text-lg">{scenario.message}</p>
            <LinkPreview text={scenario.linkText} answered={answered} />
          </div>
        </div>
      ) : (
        <div className="mx-auto max-w-md rounded-[32px] border border-hairline-strong bg-surface-card p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3 border-b border-hairline pb-4">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full border border-hairline-strong bg-surface-elevated text-ink">
                <Icon name="message" className="size-4" />
              </span>
              <span className="truncate text-base font-medium text-ink">{scenario.sender}</span>
            </div>
            <Badge variant="neutral">{t('phishing.smsChannel')}</Badge>
          </div>

          <div className="mt-5 space-y-4">
            <div className="space-y-4 rounded-xl rounded-tl-xs border border-hairline bg-surface-elevated p-4 sm:p-5">
              <p className="whitespace-pre-line text-base leading-relaxed text-body">{scenario.message}</p>
              <LinkPreview text={scenario.linkText} answered={answered} />
            </div>
          </div>
        </div>
      )}

      {/* Answer options */}
      <fieldset className="space-y-3">
        <legend className="font-display text-xl font-normal text-ink sm:text-2xl">{t('phishing.prompt')}</legend>
        <div className="grid gap-3">
          {scenario.options.map((option, index) => {
            const isSelected = selectedIndex === index
            const showCorrect = answered && option.isCorrect
            const showWrong = answered && isSelected && !option.isCorrect

            let style = 'border-mute/50 bg-surface-card text-ink hover:border-ink hover:bg-surface-elevated'
            if (showCorrect) {
              style = 'border-safe bg-safe-tint text-ink'
            } else if (showWrong) {
              style = 'border-signal bg-signal-tint text-ink'
            } else if (answered) {
              style = 'border-hairline bg-surface-deep text-ash'
            }

            return (
              <button
                key={option.text}
                type="button"
                disabled={answered}
                aria-pressed={isSelected}
                onClick={() => handleSelect(index)}
                className={`flex min-h-14 w-full items-center justify-between gap-3 rounded-lg border px-4 py-3.5 text-left text-base font-medium transition-colors sm:px-5 sm:text-lg disabled:cursor-default ${style}`}
              >
                <span className="min-w-0">{option.text}</span>
                {answered && (showCorrect || showWrong) && (
                  <span className="flex shrink-0 items-center gap-2">
                    <span
                      className={`font-mono text-xs uppercase tracking-[0.04em] ${
                        showCorrect ? 'text-safe' : 'text-signal'
                      }`}
                    >
                      {showWrong
                        ? t('phishing.yourChoice')
                        : isSelected
                          ? t('phishing.yourChoice')
                          : t('phishing.bestChoice')}
                    </span>
                    <span
                      className={`flex size-6 items-center justify-center rounded-full border bg-surface-card ${
                        showCorrect ? 'border-safe text-safe' : 'border-signal text-signal'
                      }`}
                    >
                      <Icon name={showCorrect ? 'check' : 'close'} className="size-3.5" />
                    </span>
                  </span>
                )}
              </button>
            )
          })}
        </div>
      </fieldset>
    </div>
  )
}

function LinkPreview({ text, answered }) {
  return (
    <div className="rounded-lg border border-hairline-strong bg-surface-deep px-3.5 py-2.5">
      <p className="flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.05em] text-mute">
        <Icon name="link" className="size-3.5 text-mute" />
        {t('phishing.linkPreviewLabel')}
      </p>
      <p className="mt-1.5 wrap-anywhere font-mono text-sm">
        <span className={answered ? 'q-sus' : 'text-ink underline decoration-mute underline-offset-4'}>{text}</span>
      </p>
    </div>
  )
}
