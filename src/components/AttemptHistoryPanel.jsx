import { useMemo, useState } from 'react'
import { useLocale } from '../context/LocaleContext.jsx'
import { getAiPersona } from '../lib/aiPersonas.js'
import Icon from './Icon.jsx'
import Badge from './ui/Badge.jsx'
import Button from './ui/Button.jsx'

const FILTER_KEYS = ['all', 'phishing', 'fake-website', 'scam-call', 'ai-call']

const CATEGORY_ICONS = {
  phishing: 'message',
  'fake-website': 'globe',
  'scam-call': 'phone',
  'ai-call': 'mic',
}

function formatDateTime(iso, locale) {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '—'
  const loc = locale === 'kk' ? 'kk-KZ' : locale === 'ru' ? 'ru-RU' : 'en-US'
  return date.toLocaleString(loc, {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function formatDuration(ms, t) {
  if (!ms || ms < 1000) return null
  const totalSec = Math.round(ms / 1000)
  const mins = Math.floor(totalSec / 60)
  const secs = totalSec % 60
  if (mins === 0) return t('vulnerability.durationSec', { s: secs })
  return t('vulnerability.durationMinSec', { m: mins, s: secs })
}

export default function AttemptHistoryPanel({ history = [], loading, error, onRetry }) {
  const { locale, t } = useLocale()
  const [filter, setFilter] = useState('all')
  const [expandedId, setExpandedId] = useState(null)

  const counts = useMemo(() => {
    const map = { all: history.length, phishing: 0, 'fake-website': 0, 'scam-call': 0, 'ai-call': 0 }
    for (const item of history) {
      if (map[item.category] !== undefined) {
        map[item.category] += 1
      }
    }
    return map
  }, [history])

  const visibleHistory = useMemo(
    () => (filter === 'all' ? history : history.filter((item) => item.category === filter)),
    [history, filter],
  )

  if (loading && history.length === 0) {
    return (
      <div className="space-y-3">
        <div className="h-20 animate-pulse rounded-xl border border-hairline-strong bg-surface-card" />
        <div className="h-20 animate-pulse rounded-xl border border-hairline-strong bg-surface-card" />
        <div className="h-20 animate-pulse rounded-xl border border-hairline-strong bg-surface-card" />
      </div>
    )
  }

  if (error && history.length === 0) {
    return (
      <div
        role="alert"
        className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-signal/60 bg-signal-tint p-5"
      >
        <div className="flex items-start gap-2.5 text-sm text-ink">
          <Icon name="warning" className="mt-0.5 size-4 shrink-0 text-signal" />
          <span>{error}</span>
        </div>
        <Button type="button" variant="secondary" className="h-10 px-4 text-sm" onClick={onRetry}>
          {t('vulnerability.retry')}
        </Button>
      </div>
    )
  }

  if (history.length === 0) {
    return (
      <div className="space-y-5 rounded-2xl border border-hairline-strong bg-surface-card p-8 text-center">
        <span className="mx-auto flex size-12 items-center justify-center rounded-xl border border-hairline-strong bg-surface-elevated text-mute">
          <Icon name="fileText" className="size-5" />
        </span>
        <div className="space-y-2">
          <h2 className="font-display text-2xl font-normal text-ink">{t('attemptHistory.emptyTitle')}</h2>
          <p className="mx-auto max-w-md text-sm text-charcoal">{t('attemptHistory.emptyText')}</p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <Button to="/simulations" variant="primary">
            {t('attemptHistory.emptyCtaSimulations')}
            <Icon name="arrowRight" className="size-4" />
          </Button>
          <Button to="/ai-call" variant="secondary">
            {t('attemptHistory.emptyCtaAiCall')}
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-5">
      {/* Category filter strip */}
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label={t('attemptHistory.filterLabel')}>
        {FILTER_KEYS.map((key) => {
          const active = filter === key
          return (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-medium transition-colors ${
                active
                  ? 'border-ink bg-primary text-primary-on'
                  : 'border-hairline-strong bg-surface-card text-charcoal hover:border-mute hover:text-ink'
              }`}
            >
              <span>{key === 'all' ? t('attemptHistory.filterAll') : t(`vulnerability.categories.${key}`)}</span>
              <span
                className={`rounded-md px-1.5 py-0.5 font-mono text-[10px] ${
                  active ? 'bg-black/15 text-primary-on' : 'bg-surface-elevated text-mute'
                }`}
              >
                {counts[key]}
              </span>
            </button>
          )
        })}
      </div>

      {visibleHistory.length === 0 ? (
        <div className="rounded-xl border border-hairline-strong bg-surface-card p-6 text-center text-sm text-mute">
          {t('attemptHistory.emptyFilter')}
        </div>
      ) : (
        <ul className="space-y-3">
          {visibleHistory.map((item) => {
            const isExpanded = expandedId === item.id
            const isAiCall = item.kind === 'ai-call'
            const persona = isAiCall ? getAiPersona(item.personaId) : null
            const title = isAiCall
              ? persona?.callerName?.[locale] || persona?.callerName?.ru || item.personaId
              : t(`simulations.${item.simulationId}.title`)
            const durationText = !isAiCall ? formatDuration(item.durationMs, t) : null

            const scoreVariant = isAiCall
              ? item.status === 'safe'
                ? 'success'
                : 'danger'
              : item.pct >= 85
                ? 'success'
                : item.pct < 60
                  ? 'danger'
                  : 'warning'

            return (
              <li
                key={item.id}
                className="overflow-hidden rounded-xl border border-hairline-strong bg-surface-card transition-colors hover:border-white/25"
              >
                <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-start gap-3.5">
                    <span
                      className={`flex size-10 shrink-0 items-center justify-center rounded-lg border ${
                        scoreVariant === 'danger'
                          ? 'border-signal/45 bg-signal-tint text-signal'
                          : scoreVariant === 'success'
                            ? 'border-safe/40 bg-safe-tint text-safe'
                            : 'border-hairline-strong bg-surface-elevated text-ink'
                      }`}
                    >
                      <Icon name={CATEGORY_ICONS[item.category] || 'shield'} className="size-4" />
                    </span>

                    <div className="min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-[11px] uppercase tracking-[0.05em] text-mute">
                          {t(`vulnerability.categories.${item.category}`)}
                        </span>
                        {!isAiCall && item.attemptNumber && (
                          <span className="rounded border border-hairline-strong bg-surface-deep px-1.5 py-0.5 font-mono text-[10px] text-ash">
                            #{item.attemptNumber}
                          </span>
                        )}
                        {isAiCall && (
                          <Badge variant={item.status === 'safe' ? 'success' : 'danger'}>
                            {t(item.status === 'safe' ? 'attemptHistory.callSafe' : 'attemptHistory.callScammed')}
                          </Badge>
                        )}
                        <span className="rounded border border-hairline bg-surface-deep px-1.5 py-0.5 font-mono text-[10px] uppercase text-ash">
                          {item.locale}
                        </span>
                      </div>

                      <h3 className="font-display text-xl font-normal leading-snug text-ink">{title}</h3>

                      <div className="flex flex-wrap items-center gap-3 font-mono text-xs text-ash">
                        <span>{formatDateTime(item.completedAt, locale)}</span>
                        {durationText && (
                          <>
                            <span className="text-stone">·</span>
                            <span>{durationText}</span>
                          </>
                        )}
                        {isAiCall && (
                          <>
                            <span className="text-stone">·</span>
                            <span>{t('attemptHistory.turnsCount', { count: item.turnCount })}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-3 sm:justify-end">
                    <div className="text-left sm:text-right">
                      <Badge variant={scoreVariant}>
                        {item.score} / {item.maxScore}
                      </Badge>
                    </div>
                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? null : item.id)}
                      aria-expanded={isExpanded}
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-hairline-strong bg-surface-elevated px-3 font-mono text-[11px] uppercase tracking-[0.04em] text-charcoal transition-colors hover:border-mute hover:text-ink"
                    >
                      {t(isExpanded ? 'attemptHistory.hideDetails' : 'attemptHistory.showDetails')}
                    </button>
                  </div>
                </div>

                {/* Expandable Forensic Breakdown */}
                {isExpanded && (
                  <div className="border-t border-hairline bg-surface-deep px-5 py-4">
                    {!isAiCall ? (
                      item.scenarios.length > 0 ? (
                        <ul className="space-y-2.5">
                          {item.scenarios.map((sc, idx) => {
                            const scTitle = sc.titles?.[locale] || sc.titles?.ru || sc.titles?.en || sc.scenarioId
                            return (
                              <li
                                key={`${item.id}-${sc.scenarioId || idx}`}
                                className="flex flex-col gap-2 rounded-lg border border-hairline bg-surface-card px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                              >
                                <div className="flex items-start gap-2.5">
                                  <Icon
                                    name={sc.isCorrect ? 'check' : 'warning'}
                                    className={`mt-0.5 size-4 shrink-0 ${sc.isCorrect ? 'text-safe' : 'text-signal'}`}
                                  />
                                  <div className="space-y-1">
                                    <p className="text-sm text-ink">{scTitle}</p>
                                    {sc.missedSigns.length > 0 && (
                                      <div className="flex flex-wrap items-center gap-1.5">
                                        <span className="font-mono text-[10px] uppercase tracking-[0.04em] text-mute">
                                          {t('attemptHistory.missedLabel')}
                                        </span>
                                        {sc.missedSigns.map((sign) => (
                                          <span
                                            key={sign}
                                            className="rounded border border-signal/40 bg-signal-tint px-1.5 py-0.5 font-mono text-[10px] text-signal"
                                          >
                                            {t(`vulnerability.signs.${sign}`)}
                                          </span>
                                        ))}
                                      </div>
                                    )}
                                  </div>
                                </div>
                                <span
                                  className={`shrink-0 font-mono text-xs ${
                                    sc.isCorrect ? 'text-safe' : 'text-signal'
                                  }`}
                                >
                                  {sc.points} / 10
                                </span>
                              </li>
                            )
                          })}
                        </ul>
                      ) : (
                        <p className="text-xs text-mute">{t('attemptHistory.noBreakdown')}</p>
                      )
                    ) : item.debrief ? (
                      <div className="space-y-3 text-sm">
                        {item.debrief.summary && <p className="leading-relaxed text-body">{item.debrief.summary}</p>}
                        {item.debrief.mistakes.length > 0 && (
                          <div className="space-y-1">
                            <p className="font-mono text-[11px] uppercase tracking-[0.05em] text-signal">
                              {t('attemptHistory.mistakesLabel')}
                            </p>
                            <ul className="space-y-1 text-xs text-charcoal">
                              {item.debrief.mistakes.map((m, i) => (
                                <li key={i} className="flex items-start gap-2">
                                  <span className="mt-1 size-1.5 shrink-0 rounded-full bg-signal" />
                                  <span>{m}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                        {item.debrief.strengths.length > 0 && (
                          <div className="space-y-1">
                            <p className="font-mono text-[11px] uppercase tracking-[0.05em] text-safe">
                              {t('attemptHistory.strengthsLabel')}
                            </p>
                            <ul className="space-y-1 text-xs text-charcoal">
                              {item.debrief.strengths.map((s, i) => (
                                <li key={i} className="flex items-start gap-2">
                                  <span className="mt-1 size-1.5 shrink-0 rounded-full bg-safe" />
                                  <span>{s}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                        {item.debrief.tips.length > 0 && (
                          <div className="space-y-1">
                            <p className="font-mono text-[11px] uppercase tracking-[0.05em] text-mute">
                              {t('attemptHistory.tipsLabel')}
                            </p>
                            <ul className="space-y-1 text-xs text-charcoal">
                              {item.debrief.tips.map((tip, i) => (
                                <li key={i} className="flex items-start gap-2">
                                  <span className="mt-1 size-1.5 shrink-0 rounded-full bg-ash" />
                                  <span>{tip}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>
                    ) : (
                      <p className="text-xs text-mute">{t('attemptHistory.noBreakdown')}</p>
                    )}
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
