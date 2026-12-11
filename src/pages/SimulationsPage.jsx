import { Link } from 'react-router-dom'
import Icon from '../components/Icon.jsx'
import SimulationCard from '../components/SimulationCard.jsx'
import AiScenarioGenerator from '../components/simulation/AiScenarioGenerator.jsx'
import Badge from '../components/ui/Badge.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import { useProgress } from '../context/ProgressContext.jsx'
import { MAX_SIMULATION_SCORE } from '../lib/scoring.js'
import { SIMULATIONS } from '../lib/simulations.js'

export default function SimulationsPage() {
  const { progress } = useProgress()
  const { t } = useLocale()

  return (
    <div className="space-y-12">
      <div>
        <p className="font-mono text-xs uppercase tracking-[0.06em] text-mute">{t('simulationsPage.eyebrow')}</p>
        <h1 className="mt-2 font-display text-4xl font-normal leading-none tracking-[-0.01em] text-ink sm:text-5xl">
          {t('simulationsPage.title')}
        </h1>
        <p className="mt-4 max-w-2xl text-charcoal">{t('simulationsPage.intro')}</p>

        <ul className="mt-8 grid gap-4 sm:grid-cols-2 sm:gap-6">
          {SIMULATIONS.map((sim, idx) => {
            const saved = progress[sim.id]
            const footer = !sim.enabled ? (
              <Badge variant="neutral">{t('simulationsPage.comingSoon')}</Badge>
            ) : (
              <>
                <Badge variant={saved ? 'success' : 'neutral'}>
                  {saved && <Icon name="check" className="size-3.5" />}
                  {t(saved ? 'simulationsPage.completed' : 'simulationsPage.notCompleted')}
                </Badge>
                <span className="font-mono text-sm text-ink">
                  {t('simulationsPage.scoreLabel', {
                    score: saved ? saved.score : 0,
                    max: saved ? saved.maxScore : MAX_SIMULATION_SCORE,
                  })}
                </span>
              </>
            )

            return (
              <li key={sim.id}>
                <SimulationCard
                  simulation={sim}
                  indexLabel={t('home.caseLabel', { number: idx + 1 })}
                  headingLevel="h2"
                  actionLabel={t(saved ? 'simulationsPage.replay' : 'simulationsPage.start')}
                  footer={footer}
                />
              </li>
            )
          })}
        </ul>
      </div>

      {/* Live AI Scam Call Banner */}
      <Link
        to="/ai-call"
        className="group flex flex-col justify-between gap-4 rounded-xl border border-hairline-strong bg-surface-card p-6 transition-colors hover:border-mute hover:bg-surface-elevated sm:flex-row sm:items-center sm:p-7"
      >
        <div className="space-y-1.5">
          <p className="inline-flex items-center gap-2 font-mono text-xs uppercase tracking-[0.05em] text-signal">
            <Icon name="sparkle" className="size-3.5" />
            {t('aiCall.eyebrow')}
          </p>
          <h2 className="font-display text-2xl font-normal text-ink sm:text-3xl">{t('home.aiCallTitle')}</h2>
          <p className="max-w-2xl text-sm text-charcoal sm:text-base">{t('home.aiCallDesc')}</p>
        </div>
        <span className="inline-flex shrink-0 items-center gap-1.5 font-mono text-xs uppercase tracking-[0.04em] text-ink">
          {t('home.aiCallCta')}
          <Icon name="arrowRight" className="size-4 transition-transform group-hover:translate-x-1" />
        </span>
      </Link>

      {/* On-demand AI Scenario Generator */}
      <AiScenarioGenerator />
    </div>
  )
}
