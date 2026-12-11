import { useState } from 'react'
import Button from '../ui/Button.jsx'
import Icon from '../Icon.jsx'
import { evaluateFakeWebsite } from '../../lib/scoring.js'
import { t } from '../../i18n/index.js'

const ADDRESS_IDS = new Set(['address-url', 'address-https'])

/**
 * Fake website simulation renderer.
 * Displays a mock browser window with a flaggable address bar (HTTPS status + URL)
 * and flaggable page elements styled by id prefix (header-, notice-, text-, field-, button-, footer-).
 */
export default function FakeWebsiteRenderer({ scenario, onAnswer }) {
  const [flaggedIds, setFlaggedIds] = useState([])
  const [evaluation, setEvaluation] = useState(null)

  const submitted = evaluation !== null
  const flaggedSet = new Set(flaggedIds)

  const httpsElement = scenario.elements.find((el) => el.id === 'address-https')
  const urlElement = scenario.elements.find((el) => el.id === 'address-url')
  const pageElements = scenario.elements.filter((el) => !ADDRESS_IDS.has(el.id))

  function toggleFlag(id) {
    if (submitted) return
    setFlaggedIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]))
  }

  function handleSubmit() {
    if (submitted) return
    const result = evaluateFakeWebsite(scenario.elements, flaggedIds)
    setEvaluation(result)

    const totalSuspicious = result.found.length + result.missed.length
    const feedback =
      result.points > 0
        ? t('fakeWebsite.summaryPerfect', { total: totalSuspicious })
        : t('fakeWebsite.summaryPartial', {
            found: result.found.length,
            total: totalSuspicious,
            missed: result.missed.length,
            falsePositives: result.falsePositives.length,
          })

    const mistakes = [
      ...result.missed.map((el) =>
        t('fakeWebsite.mistakeMissed', { label: el.label, explanation: el.explanation }),
      ),
      ...result.falsePositives.map((el) =>
        t('fakeWebsite.mistakeFalsePositive', { label: el.label, explanation: el.explanation }),
      ),
    ]

    onAnswer({
      points: result.points,
      feedback,
      mistakes,
      answer: { scenarioId: scenario.id, flaggedIds },
    })
  }

  function getElementStatus(el) {
    const isFlagged = flaggedSet.has(el.id)
    if (!submitted) return isFlagged ? 'flagged' : 'idle'
    if (el.isSuspicious && isFlagged) return 'found'
    if (el.isSuspicious && !isFlagged) return 'missed'
    if (!el.isSuspicious && isFlagged) return 'falsePositive'
    return 'safe'
  }

  return (
    <div className="space-y-6">
      {/* Instructions + counter */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-hairline-strong bg-surface-card px-4 py-3.5 text-sm text-body sm:text-base">
        <p className="min-w-0 flex-1">{t('fakeWebsite.instructions')}</p>
        <span className="shrink-0 rounded-full border border-hairline-strong bg-surface-elevated px-3.5 py-1 font-mono text-xs uppercase tracking-[0.04em] text-ink">
          {t('fakeWebsite.flaggedCount', { count: flaggedIds.length })}
        </span>
      </div>

      {/* Simulated browser window (QORGAU ProductFrame style) */}
      <div className="overflow-hidden rounded-xl border border-hairline-strong bg-surface-deep">
        {/* Browser tab strip */}
        <div className="flex items-center gap-3 border-b border-hairline bg-surface-card px-3.5 py-2.5 sm:px-4">
          <div className="flex shrink-0 items-center gap-1.5" aria-hidden="true">
            <span className="size-2.5 rounded-full bg-stone" />
            <span className="size-2.5 rounded-full bg-stone" />
            <span className="size-2.5 rounded-full bg-stone" />
          </div>
          <div className="min-w-0 flex-1 truncate rounded-md border border-hairline bg-surface-elevated px-3 py-1 font-mono text-xs text-body">
            {scenario.pageTitle}
          </div>
        </div>

        {/* Simulated address bar */}
        <div className="flex flex-col gap-2 border-b border-hairline bg-surface-deep p-2.5 sm:flex-row sm:items-stretch sm:px-4 sm:py-3">
          {httpsElement && (
            <button
              type="button"
              disabled={submitted}
              aria-pressed={flaggedSet.has(httpsElement.id)}
              aria-label={`${httpsElement.label}: ${httpsElement.content}`}
              onClick={() => toggleFlag(httpsElement.id)}
              className={`inline-flex min-h-11 shrink-0 items-center justify-between gap-2 rounded-lg border px-3 py-2 font-mono text-xs uppercase tracking-[0.04em] transition-colors sm:justify-start disabled:cursor-default ${statusRing(
                getElementStatus(httpsElement),
                scenario.hasHttps ? 'bg-surface-card text-safe' : 'bg-surface-card text-signal',
              )}`}
            >
              <span className="inline-flex items-center gap-1.5">
                <Icon
                  name={scenario.hasHttps ? 'lock' : 'warning'}
                  className={`size-4 shrink-0 ${scenario.hasHttps ? 'text-safe' : 'text-signal'}`}
                />
                <span>{t(scenario.hasHttps ? 'fakeWebsite.httpsSecure' : 'fakeWebsite.httpsNotSecure')}</span>
              </span>
              <StatusPill status={getElementStatus(httpsElement)} compact />
            </button>
          )}

          {urlElement && (
            <button
              type="button"
              disabled={submitted}
              aria-pressed={flaggedSet.has(urlElement.id)}
              aria-label={`${urlElement.label}: ${urlElement.content}`}
              onClick={() => toggleFlag(urlElement.id)}
              className={`flex min-h-11 min-w-0 flex-1 items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left font-mono text-sm transition-colors disabled:cursor-default ${statusRing(
                getElementStatus(urlElement),
                'bg-surface-card text-ink',
              )}`}
            >
              <span className="min-w-0 wrap-anywhere">{scenario.url}</span>
              <StatusPill status={getElementStatus(urlElement)} compact />
            </button>
          )}
        </div>

        {/* Mock webpage body */}
        <div className="space-y-3.5 p-4 sm:p-6">
          {pageElements.map((el) => {
            const status = getElementStatus(el)
            return (
              <button
                key={el.id}
                type="button"
                disabled={submitted}
                aria-pressed={flaggedSet.has(el.id)}
                aria-label={`${el.label}: ${el.content}`}
                onClick={() => toggleFlag(el.id)}
                className={`group block w-full rounded-lg border p-4 text-left transition-colors disabled:cursor-default ${statusRing(
                  status,
                  elementBaseBg(el.id),
                )}`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2.5">
                  <div className="min-w-0 flex-1">
                    <PageElementBody element={el} />
                  </div>
                  <StatusPill status={status} />
                </div>
              </button>
            )
          })}
        </div>
      </div>

      {/* Submit button */}
      {!submitted && (
        <div className="flex justify-end">
          <Button onClick={handleSubmit} className="w-full sm:w-auto">
            {t('fakeWebsite.submit')}
          </Button>
        </div>
      )}

      {/* Detailed breakdown after submission */}
      {submitted && (
        <section
          aria-labelledby="website-breakdown-heading"
          className="motion-safe:animate-fade-in space-y-6 rounded-xl border border-hairline-strong bg-surface-card p-5 sm:p-6"
        >
          <h3 id="website-breakdown-heading" className="font-display text-2xl font-normal text-ink">
            {t('fakeWebsite.resultsHeading')}
          </h3>

          <BreakdownGroup
            heading={t('fakeWebsite.foundHeading', { count: evaluation.found.length })}
            items={evaluation.found}
            tone="safe"
          />

          <BreakdownGroup
            heading={t('fakeWebsite.missedHeading', { count: evaluation.missed.length })}
            items={evaluation.missed}
            tone="signal"
          />

          <BreakdownGroup
            heading={t('fakeWebsite.falsePositivesHeading', { count: evaluation.falsePositives.length })}
            items={evaluation.falsePositives}
            tone="neutral"
          />
        </section>
      )}
    </div>
  )
}

function elementBaseBg(id) {
  if (id.startsWith('header-')) return 'bg-surface-elevated text-ink'
  if (id.startsWith('notice-')) return 'bg-signal-tint/70 text-ink'
  if (id.startsWith('footer-')) return 'bg-canvas text-ash'
  return 'bg-surface-card text-body'
}

function statusRing(status, idleBg) {
  switch (status) {
    case 'flagged':
      return `${idleBg} border-ink ring-1 ring-ink`
    case 'found':
      return `${idleBg} border-safe ring-1 ring-safe/60`
    case 'missed':
      return `${idleBg} border-signal ring-1 ring-signal/60`
    case 'falsePositive':
      return `${idleBg} border-mute border-dashed ring-1 ring-mute/50`
    case 'safe':
      return `${idleBg} border-hairline opacity-65`
    default:
      return `${idleBg} border-hairline-strong hover:border-mute`
  }
}

function StatusPill({ status, compact = false }) {
  if (status === 'idle' || status === 'safe') return null

  const styles = {
    flagged: 'border-ink bg-primary text-primary-on',
    found: 'border-safe/70 bg-safe-tint text-safe',
    missed: 'border-signal/70 bg-signal-tint text-signal',
    falsePositive: 'border-mute bg-surface-elevated text-ink',
  }
  const icons = {
    flagged: 'flag',
    found: 'check',
    missed: 'warning',
    falsePositive: 'close',
  }
  const labels = {
    flagged: t('fakeWebsite.flaggedBadge'),
    found: t('fakeWebsite.foundBadge'),
    missed: t('fakeWebsite.missedBadge'),
    falsePositive: t('fakeWebsite.falsePositiveBadge'),
  }

  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono text-[11px] uppercase tracking-[0.04em] ${styles[status]}`}
    >
      <Icon name={icons[status]} className="size-3.5" />
      {!compact && <span>{labels[status]}</span>}
      {compact && <span className="sr-only">{labels[status]}</span>}
    </span>
  )
}

function PageElementBody({ element }) {
  const { id, content } = element

  if (id.startsWith('header-')) {
    return (
      <div className="flex items-center gap-3">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-md border border-hairline-strong bg-surface-card font-display text-lg text-ink">
          {content.charAt(0)}
        </span>
        <span className="text-base font-medium tracking-tight text-ink sm:text-lg">{content}</span>
      </div>
    )
  }

  if (id.startsWith('notice-')) {
    return (
      <div className="flex items-start gap-2.5">
        <Icon name="warning" className="mt-0.5 size-5 shrink-0 text-signal" />
        <p className="text-base font-medium leading-snug text-ink">{content}</p>
      </div>
    )
  }

  if (id.startsWith('text-')) {
    return <p className="font-display text-xl font-normal leading-snug text-ink sm:text-2xl">{content}</p>
  }

  if (id.startsWith('field-')) {
    const lines = content.split('\n')
    return (
      <div className="space-y-3">
        {lines.map((line) => (
          <div key={line} className="space-y-1.5">
            <span className="block text-sm font-medium text-charcoal">{line}</span>
            <span
              aria-hidden="true"
              className="block h-10 w-full rounded-md border border-hairline-strong bg-surface-deep px-3 py-2 font-mono text-sm text-stone"
            >
              ••••••••
            </span>
          </div>
        ))}
      </div>
    )
  }

  if (id.startsWith('button-')) {
    return (
      <span className="inline-flex min-h-10 items-center justify-center rounded-lg border border-hairline-strong bg-surface-elevated px-5 py-2 text-sm font-medium text-ink">
        {content}
      </span>
    )
  }

  if (id.startsWith('footer-')) {
    return <p className="font-mono text-xs leading-relaxed text-ash">{content}</p>
  }

  return <p className="text-base text-body">{content}</p>
}

function BreakdownGroup({ heading, items, tone }) {
  const styles = {
    safe: {
      heading: 'text-safe',
      item: 'border-safe/40 bg-safe-tint',
      badge: 'border-safe bg-surface-card text-safe',
      icon: 'check',
    },
    signal: {
      heading: 'text-signal',
      item: 'border-signal/45 bg-signal-tint',
      badge: 'border-signal bg-surface-card text-signal',
      icon: 'warning',
    },
    neutral: {
      heading: 'text-mute',
      item: 'border-hairline-strong bg-surface-elevated',
      badge: 'border-mute bg-surface-card text-ink',
      icon: 'close',
    },
  }[tone]

  return (
    <div className="space-y-2.5">
      <h4 className={`font-mono text-xs uppercase tracking-[0.05em] ${styles.heading}`}>{heading}</h4>
      {items.length === 0 ? (
        <p className="text-sm text-ash">{t('fakeWebsite.noneInGroup')}</p>
      ) : (
        <ul className="space-y-2.5">
          {items.map((el) => (
            <li key={el.id} className={`flex gap-3 rounded-lg border p-3.5 ${styles.item}`}>
              <span className={`mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full border ${styles.badge}`}>
                <Icon name={styles.icon} className="size-3.5" />
              </span>
              <div className="min-w-0 space-y-1">
                <p className="text-base font-medium text-ink">{el.label}</p>
                <p className="text-sm leading-relaxed text-body sm:text-base">{el.explanation}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
