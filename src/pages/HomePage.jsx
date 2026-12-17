import { Link } from 'react-router-dom'
import Icon from '../components/Icon.jsx'
import SimulationCard from '../components/SimulationCard.jsx'
import Button from '../components/ui/Button.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import { useProgress } from '../context/ProgressContext.jsx'
import { ACTIVE_SIMULATIONS } from '../lib/simulations.js'

export default function HomePage() {
  const { user } = useAuth()
  const { t } = useLocale()
  const { progress, totalScore, maxTotalScore, completedCount, totalSimulations } = useProgress()

  const percent = maxTotalScore > 0 ? Math.round((totalScore / maxTotalScore) * 100) : 0
  const nextSimulation = ACTIVE_SIMULATIONS.find((sim) => !progress[sim.id])
  const primaryTo = nextSimulation ? `/simulations/${nextSimulation.id}` : '/simulations'
  const primaryLabel =
    completedCount === 0
      ? t('home.start')
      : nextSimulation
        ? t('home.continueTraining')
        : t('home.openSimulation')
  const profilePath = user ? '/account' : '/progress'

  return (
    <div className="space-y-10 sm:space-y-12">
      {/* Compact dashboard progress mini-bar (for signed-in users) or quick signup bar (for guests) */}
      {user ? (
        <section
          aria-label={t('home.progressEyebrow')}
          className="rounded-2xl border border-hairline-strong bg-surface-card px-5 py-5 sm:px-6 sm:py-5"
        >
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 font-mono text-xs uppercase tracking-[0.06em] text-mute">
                <span
                  className={`size-1.5 shrink-0 rounded-full ${completedCount > 0 ? 'bg-safe' : 'bg-signal'}`}
                  aria-hidden="true"
                />
                <span>{t('home.progressEyebrow')}</span>
                <span className="text-stone" aria-hidden="true">
                  ·
                </span>
                <span className="text-charcoal">
                  {t('home.progressCompleted', { completed: completedCount, total: totalSimulations })}
                </span>
              </div>

              <div className="mt-2.5 flex items-baseline gap-3">
                <h1 className="font-display text-3xl font-normal leading-none tracking-[-0.02em] text-ink sm:text-4xl">
                  {t('progressPage.totalScoreValue', { score: totalScore, max: maxTotalScore })}
                </h1>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-semibold tabular-nums leading-tight ${
                    totalScore > 0 ? 'bg-safe/20 text-[#7ee0af]' : 'bg-white/[0.08] text-mute'
                  }`}
                >
                  {percent}%
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <Button to={primaryTo} variant="primary" className="h-11 px-4 text-sm">
                {primaryLabel}
                <Icon name="arrowRight" className="size-4" />
              </Button>
              <Button to={profilePath} variant="secondary" className="h-11 px-4 text-sm">
                <Icon name="user" className="size-4 text-mute" />
                {t('home.openProfileProgress')}
              </Button>
            </div>
          </div>

          {/* 3-segment simulation completion indicator */}
          <div
            className="mt-4 grid grid-cols-3 gap-2"
            role="progressbar"
            aria-valuenow={totalScore}
            aria-valuemin={0}
            aria-valuemax={maxTotalScore}
            aria-label={t('progressPage.totalScoreProgressLabel')}
          >
            {ACTIVE_SIMULATIONS.map((sim) => {
              const done = Boolean(progress[sim.id])
              return (
                <span
                  key={sim.id}
                  title={t(`simulations.${sim.id}.title`)}
                  className={`h-1.5 rounded-full transition-colors duration-300 ${
                    done ? 'bg-safe' : 'bg-white/[0.08]'
                  }`}
                />
              )
            })}
          </div>
        </section>
      ) : (
        <section
          aria-label={t('home.guestRegisterEyebrow')}
          className="rounded-2xl border border-hairline-strong bg-surface-card px-5 py-5 sm:px-6 sm:py-5"
        >
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 font-mono text-xs uppercase tracking-[0.06em] text-mute">
                <span className="size-1.5 shrink-0 rounded-full bg-safe" aria-hidden="true" />
                <span>{t('home.guestRegisterEyebrow')}</span>
              </div>
              <h1 className="mt-2 font-display text-2xl font-normal leading-snug tracking-[-0.01em] text-ink sm:text-3xl">
                {t('home.guestRegisterTitle')}
              </h1>
              <p className="mt-1 text-sm text-charcoal">{t('home.guestRegisterDesc')}</p>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2.5">
              <Button
                to="/login"
                state={{ initialMode: 'signup', from: primaryTo }}
                variant="primary"
                className="h-11 px-4 text-sm"
              >
                {t('auth.tabSignUp')}
                <Icon name="arrowRight" className="size-4" />
              </Button>
              <Button
                to="/login"
                state={{ initialMode: 'signin', from: '/' }}
                variant="secondary"
                className="h-11 px-4 text-sm"
              >
                {t('auth.tabSignIn')}
              </Button>
            </div>
          </div>
        </section>
      )}

      {/* AI Defence Lab highlight */}
      <section aria-labelledby="home-ai-heading">
        <p className="inline-flex items-center gap-2 font-mono text-xs uppercase tracking-[0.06em] text-mute">
          <Icon name="sparkle" className="size-3.5 text-signal" />
          {t('home.aiEyebrow')}
        </p>
        <h2
          id="home-ai-heading"
          className="mt-2 font-display text-3xl font-normal leading-tight tracking-[-0.01em] text-ink sm:text-4xl"
        >
          {t('home.aiHeading')}
        </h2>
        <p className="mt-2 max-w-2xl text-charcoal">{t('home.aiIntro')}</p>

        <div className="mt-7 grid gap-4 sm:grid-cols-2 sm:gap-6">
          <Link
            to="/ai-call"
            className="group flex flex-col justify-between rounded-xl border border-hairline-strong bg-surface-card p-6 transition-colors hover:border-mute hover:bg-surface-elevated"
          >
            <div>
              <div className="flex items-center justify-between gap-3">
                <span className="inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-[0.04em] text-signal">
                  <Icon name="sparkle" className="size-3.5" />
                  VOICE · TTS + STT
                </span>
                <span className="flex size-10 items-center justify-center rounded-lg border border-hairline-strong bg-surface-elevated text-ink">
                  <Icon name="phone" className="size-5" />
                </span>
              </div>
              <h3 className="mt-4 font-display text-2xl font-normal text-ink sm:text-[26px]">{t('home.aiCallTitle')}</h3>
              <p className="mt-2.5 text-sm leading-relaxed text-charcoal sm:text-base">{t('home.aiCallDesc')}</p>
            </div>
            <div className="mt-6 flex items-center justify-end border-t border-hairline pt-4">
              <span className="inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-[0.04em] text-ink">
                {t('home.aiCallCta')}
                <Icon name="arrowRight" className="size-4 transition-transform group-hover:translate-x-1" />
              </span>
            </div>
          </Link>

          <Link
            to="/check"
            className="group flex flex-col justify-between rounded-xl border border-hairline-strong bg-surface-card p-6 transition-colors hover:border-mute hover:bg-surface-elevated"
          >
            <div>
              <div className="flex items-center justify-between gap-3">
                <span className="inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-[0.04em] text-mute">
                  <Icon name="sparkle" className="size-3.5 text-ink" />
                  SMS · EMAIL · URL
                </span>
                <span className="flex size-10 items-center justify-center rounded-lg border border-hairline-strong bg-surface-elevated text-ink">
                  <Icon name="search" className="size-5" />
                </span>
              </div>
              <h3 className="mt-4 font-display text-2xl font-normal text-ink sm:text-[26px]">{t('home.aiCheckTitle')}</h3>
              <p className="mt-2.5 text-sm leading-relaxed text-charcoal sm:text-base">{t('home.aiCheckDesc')}</p>
            </div>
            <div className="mt-6 flex items-center justify-end border-t border-hairline pt-4">
              <span className="inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-[0.04em] text-ink">
                {t('home.aiCheckCta')}
                <Icon name="arrowRight" className="size-4 transition-transform group-hover:translate-x-1" />
              </span>
            </div>
          </Link>
        </div>
      </section>

      <section aria-labelledby="home-simulations">
        <p className="font-mono text-xs uppercase tracking-[0.06em] text-mute">{t('home.simulationsEyebrow')}</p>
        <h2
          id="home-simulations"
          className="mt-2 font-display text-3xl font-normal leading-tight tracking-[-0.01em] text-ink sm:text-4xl"
        >
          {t('home.simulationsHeading')}
        </h2>
        <p className="mt-2 text-charcoal">{t('home.simulationsIntro')}</p>
        <ul className="mt-7 grid gap-4 sm:gap-6 md:grid-cols-3">
          {ACTIVE_SIMULATIONS.map((sim, idx) => (
            <li key={sim.id}>
              <SimulationCard
                simulation={sim}
                indexLabel={t('home.caseLabel', { number: idx + 1 })}
                actionLabel={t('home.openSimulation')}
              />
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
