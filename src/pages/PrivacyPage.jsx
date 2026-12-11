import Button from '../components/ui/Button.jsx'
import { useLocale } from '../context/LocaleContext.jsx'

export default function PrivacyPage() {
  const { t } = useLocale()

  const sections = [
    { title: t('privacy.section1Title'), body: t('privacy.section1Body') },
    { title: t('privacy.section2Title'), body: t('privacy.section2Body') },
    { title: t('privacy.section3Title'), body: t('privacy.section3Body') },
    { title: t('privacy.contactTitle'), body: t('privacy.contactBody') },
  ]

  return (
    <div className="mx-auto max-w-2xl space-y-8">
      <div>
        <p className="font-mono text-xs uppercase tracking-[0.06em] text-mute">{t('privacy.eyebrow')}</p>
        <h1 className="mt-2 font-display text-4xl font-normal leading-none tracking-[-0.01em] text-ink sm:text-5xl">
          {t('privacy.title')}
        </h1>
        <p className="mt-3 font-mono text-xs uppercase tracking-[0.04em] text-ash">{t('privacy.updated')}</p>
        <p className="mt-5 text-base leading-relaxed text-body sm:text-lg">{t('privacy.intro')}</p>
      </div>

      <div className="space-y-4">
        {sections.map((section, idx) => (
          <section
            key={section.title}
            className="rounded-xl border border-hairline-strong bg-surface-card p-5 sm:p-6 space-y-2.5"
          >
            <div className="flex items-center gap-3">
              <span className="flex size-6 shrink-0 items-center justify-center bg-primary font-mono text-xs font-medium text-primary-on">
                {String(idx + 1).padStart(2, '0')}
              </span>
              <h2 className="font-display text-2xl font-normal text-ink">{section.title}</h2>
            </div>
            <p className="text-sm leading-relaxed text-charcoal sm:text-base">{section.body}</p>
          </section>
        ))}
      </div>

      <div>
        <Button to="/" variant="secondary">
          {t('privacy.backHome')}
        </Button>
      </div>
    </div>
  )
}
