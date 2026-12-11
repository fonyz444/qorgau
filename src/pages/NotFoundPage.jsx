import Button from '../components/ui/Button.jsx'
import { useLocale } from '../context/LocaleContext.jsx'

export default function NotFoundPage() {
  const { t } = useLocale()
  return (
    <div className="mx-auto max-w-lg rounded-xl border border-hairline-strong bg-surface-card px-6 py-12 text-center">
      <p className="font-mono text-xs uppercase tracking-[0.06em] text-signal">{t('notFound.eyebrow')}</p>
      <h1 className="mt-3 font-display text-4xl font-normal text-ink sm:text-5xl">{t('notFound.title')}</h1>
      <p className="mt-3 text-charcoal">{t('notFound.text')}</p>
      <Button to="/" className="mt-7">
        {t('notFound.backHome')}
      </Button>
    </div>
  )
}
