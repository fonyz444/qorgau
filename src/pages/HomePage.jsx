import Button from '../components/ui/Button.jsx'
import Icon from '../components/Icon.jsx'
import SimulationCard from '../components/SimulationCard.jsx'
import { ACTIVE_SIMULATIONS } from '../lib/simulations.js'
import { useLocale } from '../context/LocaleContext.jsx'

export default function HomePage() {
  const { t } = useLocale()
  return (
    <div className="space-y-14 sm:space-y-20">
      <section className="q-grid-bg relative overflow-hidden rounded-xl border border-hairline-strong bg-surface-card px-6 py-10 sm:px-10 sm:py-14">
        {/* Subtle forensic corner brackets */}
        <span aria-hidden="true" className="pointer-events-none absolute top-3.5 left-3.5 size-4 border-t border-l border-mute/50" />
        <span aria-hidden="true" className="pointer-events-none absolute top-3.5 right-3.5 size-4 border-t border-r border-mute/50" />
        <span aria-hidden="true" className="pointer-events-none absolute bottom-3.5 left-3.5 size-4 border-b border-l border-mute/50" />
        <span aria-hidden="true" className="pointer-events-none absolute right-3.5 bottom-3.5 size-4 border-r border-b border-mute/50" />

        {/* Subtle editorial Q motif on wide screens (inspired by QORGAU Cover) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-10 right-8 hidden select-none font-display text-[260px] leading-none font-normal text-ink/[0.045] lg:block"
        >
          Q
        </div>

        <div className="relative max-w-2xl">
          <p className="inline-flex items-center gap-2 rounded-full border border-hairline-strong bg-surface-elevated px-3.5 py-1 font-mono text-xs uppercase tracking-[0.05em] text-mute">
            <span className="size-1.5 rounded-full bg-signal" aria-hidden="true" />
            {t('home.eyebrow')}
          </p>

          <h1 className="mt-6 font-display text-5xl font-normal leading-none tracking-[-0.01em] text-ink sm:text-7xl">
            {t('home.title')}
          </h1>
          <p className="mt-3 font-mono text-xs uppercase tracking-[0.06em] text-mute sm:text-sm">
            {t('app.tagline')}
          </p>

          <p className="mt-6 text-lg leading-relaxed text-body sm:text-xl">{t('home.intro')}</p>

          <div className="mt-9">
            <Button to="/simulations" variant="primary">
              {t('home.start')}
              <Icon name="arrowRight" className="size-5" />
            </Button>
          </div>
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
        <ul className="mt-8 grid gap-4 sm:gap-6 md:grid-cols-3">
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
