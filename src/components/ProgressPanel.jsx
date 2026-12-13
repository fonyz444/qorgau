import { useState } from 'react'
import { useAuth } from '../context/AuthContext.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import { useProgress } from '../context/ProgressContext.jsx'
import { MAX_SIMULATION_SCORE } from '../lib/scoring.js'
import { ACTIVE_SIMULATIONS } from '../lib/simulations.js'
import Icon from './Icon.jsx'
import Badge from './ui/Badge.jsx'
import Button from './ui/Button.jsx'

export default function ProgressPanel({ showHeader = true }) {
  const { user, isAuthConfigured } = useAuth()
  const { t } = useLocale()
  const {
    progress,
    resetProgress,
    totalScore,
    maxTotalScore,
    completedCount,
    totalSimulations,
    syncState,
    importedGuestCount,
  } = useProgress()
  const [confirmingReset, setConfirmingReset] = useState(false)
  const [justReset, setJustReset] = useState(false)

  const percent = maxTotalScore > 0 ? Math.round((totalScore / maxTotalScore) * 100) : 0

  async function handleConfirmReset() {
    await resetProgress()
    setConfirmingReset(false)
    setJustReset(true)
  }

  return (
    <div className="space-y-8">
      {showHeader && (
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="font-mono text-xs uppercase tracking-[0.06em] text-mute">{t('progressPage.eyebrow')}</p>
            <h1 className="mt-2 font-display text-4xl font-normal leading-none tracking-[-0.01em] text-ink sm:text-5xl">
              {t('progressPage.title')}
            </h1>
            <p className="mt-4 max-w-2xl text-charcoal">{t('progressPage.intro')}</p>
          </div>

          {user && (
            <Badge variant={syncState === 'error' ? 'danger' : syncState === 'syncing' ? 'info' : 'success'}>
              {syncState === 'syncing'
                ? t('sync.syncing')
                : syncState === 'error'
                  ? t('sync.syncError')
                  : t('sync.synced')}
            </Badge>
          )}
        </div>
      )}

      {!showHeader && user && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="max-w-2xl text-sm text-charcoal sm:text-base">{t('progressPage.intro')}</p>
          <Badge variant={syncState === 'error' ? 'danger' : syncState === 'syncing' ? 'info' : 'success'}>
            {syncState === 'syncing'
              ? t('sync.syncing')
              : syncState === 'error'
                ? t('sync.syncError')
                : t('sync.synced')}
          </Badge>
        </div>
      )}

      {/* Guest prompt to sign in and sync progress */}
      {!user && isAuthConfigured && (
        <div className="flex flex-col gap-4 rounded-xl border border-hairline-strong bg-surface-card p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <p className="font-mono text-xs uppercase tracking-[0.05em] text-mute">{t('sync.guestBannerTitle')}</p>
            <p className="text-sm text-charcoal sm:text-base">{t('sync.guestBannerText')}</p>
          </div>
          <Button to="/login" variant="primary" className="w-full shrink-0 sm:w-auto">
            {t('sync.guestBannerCta')}
            <Icon name="arrowRight" className="size-4" />
          </Button>
        </div>
      )}

      {importedGuestCount > 0 && (
        <p
          role="status"
          className="motion-safe:animate-fade-in flex items-center gap-2.5 rounded-xl border border-safe/60 bg-safe-tint px-4 py-3 text-base text-ink"
        >
          <Icon name="check" className="size-5 shrink-0 text-safe" />
          {t('sync.importedNotice')}
        </p>
      )}

      {/* Summary metrics */}
      <section aria-label={t('progressPage.title')} className="grid gap-4 sm:grid-cols-2 sm:gap-6">
        <div className="rounded-xl border border-hairline-strong bg-surface-card p-6 sm:p-7">
          <p className="font-mono text-xs uppercase tracking-[0.06em] text-mute">{t('progressPage.totalScoreLabel')}</p>
          <p className="mt-4 font-display text-5xl font-normal leading-none tracking-[-0.02em] text-ink sm:text-6xl">
            {t('progressPage.totalScoreValue', { score: totalScore, max: maxTotalScore })}
          </p>
          <div
            className="mt-6 h-1.5 w-full overflow-hidden rounded-full bg-surface-elevated"
            role="progressbar"
            aria-valuenow={totalScore}
            aria-valuemin={0}
            aria-valuemax={maxTotalScore}
            aria-label={t('progressPage.totalScoreProgressLabel')}
          >
            <div
              className={`h-full rounded-full transition-all duration-500 ${
                totalScore === maxTotalScore ? 'bg-safe' : 'bg-ink'
              }`}
              style={{ width: `${percent}%` }}
            />
          </div>
        </div>

        <div className="rounded-xl border border-hairline-strong bg-surface-card p-6 sm:p-7">
          <p className="font-mono text-xs uppercase tracking-[0.06em] text-mute">{t('progressPage.completedLabel')}</p>
          <p
            className={`mt-4 font-display text-5xl font-normal leading-none tracking-[-0.02em] sm:text-6xl ${
              completedCount > 0 ? 'text-safe' : 'text-ink'
            }`}
          >
            {t('progressPage.completedValue', { completed: completedCount, total: totalSimulations })}
          </p>
          <div className="mt-6 flex gap-2" aria-hidden="true">
            {ACTIVE_SIMULATIONS.map((sim) => (
              <span
                key={sim.id}
                className={`h-1.5 flex-1 rounded-full transition-colors duration-300 ${
                  progress[sim.id] ? 'bg-safe' : 'bg-surface-elevated'
                }`}
              />
            ))}
          </div>
        </div>
      </section>

      {/* Results list */}
      <section aria-labelledby="results-list-heading" className="space-y-4">
        <h2 id="results-list-heading" className="font-display text-2xl font-normal text-ink sm:text-3xl">
          {t('progressPage.resultsHeading')}
        </h2>
        <ul className="space-y-3">
          {ACTIVE_SIMULATIONS.map((sim, idx) => {
            const saved = progress[sim.id]
            const score = saved ? saved.score : 0
            const max = saved ? saved.maxScore : MAX_SIMULATION_SCORE

            return (
              <li
                key={sim.id}
                className="flex flex-col gap-4 rounded-xl border border-hairline-strong bg-surface-card p-5 transition-colors hover:bg-surface-elevated sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-start gap-4">
                  <span className="flex size-11 shrink-0 items-center justify-center rounded-lg border border-hairline-strong bg-surface-elevated text-ink">
                    <Icon name={sim.icon} className="size-5" />
                  </span>
                  <div className="min-w-0">
                    <p className="font-mono text-xs uppercase tracking-[0.04em] text-mute">
                      {t('home.caseLabel', { number: idx + 1 })}
                    </p>
                    <h3 className="mt-0.5 font-display text-2xl font-normal leading-snug text-ink">
                      {t(`simulations.${sim.id}.title`)}
                    </h3>
                    <div className="mt-2 flex flex-wrap items-center gap-3">
                      <Badge variant={saved ? 'success' : 'neutral'}>
                        {saved && <Icon name="check" className="size-3.5" />}
                        {t(saved ? 'progressPage.completed' : 'progressPage.notCompleted')}
                      </Badge>
                      <span className="font-mono text-sm text-ink">
                        {t('progressPage.scoreValue', { score, max })}
                      </span>
                    </div>
                  </div>
                </div>

                <Button to={`/simulations/${sim.id}`} variant="secondary" className="w-full shrink-0 sm:w-auto">
                  {t(saved ? 'progressPage.replay' : 'progressPage.start')}
                  <Icon name="arrowRight" className="size-4" />
                </Button>
              </li>
            )
          })}
        </ul>
      </section>

      {/* Reset progress */}
      <section className="border-t border-hairline-strong pt-6">
        {justReset && (
          <p
            role="status"
            className="motion-safe:animate-fade-in mb-4 flex items-center gap-2.5 rounded-xl border border-safe/60 bg-safe-tint px-4 py-3 text-base text-ink"
          >
            <Icon name="check" className="size-5 shrink-0 text-safe" />
            {t('progressPage.resetDone')}
          </p>
        )}

        {confirmingReset ? (
          <div className="motion-safe:animate-fade-in space-y-4 rounded-xl border border-signal/70 bg-signal-tint p-5">
            <p className="text-base font-medium text-ink">{t('progressPage.resetConfirmText')}</p>
            <div className="flex flex-col gap-3 sm:flex-row">
              <Button variant="danger" onClick={handleConfirmReset}>
                {t('progressPage.resetConfirmYes')}
              </Button>
              <Button variant="secondary" onClick={() => setConfirmingReset(false)}>
                {t('progressPage.resetConfirmCancel')}
              </Button>
            </div>
          </div>
        ) : (
          <Button
            variant="danger"
            disabled={completedCount === 0}
            onClick={() => {
              setJustReset(false)
              setConfirmingReset(true)
            }}
          >
            {t('progressPage.resetButton')}
          </Button>
        )}
      </section>
    </div>
  )
}
