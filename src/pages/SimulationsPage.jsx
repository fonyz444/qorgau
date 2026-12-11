import Badge from '../components/ui/Badge.jsx'
import Icon from '../components/Icon.jsx'
import SimulationCard from '../components/SimulationCard.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import { useProgress } from '../context/ProgressContext.jsx'
import { SIMULATIONS } from '../lib/simulations.js'
import { MAX_SIMULATION_SCORE } from '../lib/scoring.js'

export default function SimulationsPage() {
  const { progress } = useProgress()
  const { t } = useLocale()

  return (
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
  )
}
