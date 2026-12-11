import { useState } from 'react'
import Icon from '../Icon.jsx'
import Badge from '../ui/Badge.jsx'
import Button from '../ui/Button.jsx'
import { useAuth } from '../../context/AuthContext.jsx'
import { useLocale } from '../../context/LocaleContext.jsx'
import { apiFetch } from '../../lib/api.js'
import FakeWebsiteRenderer from './FakeWebsiteRenderer.jsx'
import FeedbackBanner from './FeedbackBanner.jsx'
import PhishingRenderer from './PhishingRenderer.jsx'

const TOPICS = ['bank', 'egov', 'delivery', 'prize']
const MODULES = ['phishing', 'fake-website']

export default function AiScenarioGenerator() {
  const { user } = useAuth()
  const { locale, t } = useLocale()

  const [simulationId, setSimulationId] = useState('phishing')
  const [topic, setTopic] = useState('bank')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [scenario, setScenario] = useState(null)
  const [answerResult, setAnswerResult] = useState(null)

  async function handleGenerate() {
    setBusy(true)
    setError('')
    setAnswerResult(null)
    try {
      const data = await apiFetch('/api/ai/generate-scenario', {
        method: 'POST',
        body: { simulationId, topic, locale },
        timeoutMs: 30000,
      })
      setScenario(data.scenario)
    } catch (err) {
      setError(err?.message || t('aiGen.errorGeneric'))
    } finally {
      setBusy(false)
    }
  }

  if (!user) {
    return (
      <section className="rounded-xl border border-hairline-strong bg-surface-card p-6 sm:p-7">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1.5">
            <p className="inline-flex items-center gap-2 font-mono text-xs uppercase tracking-[0.05em] text-mute">
              <Icon name="sparkle" className="size-3.5 text-ink" />
              {t('aiGen.eyebrow')}
            </p>
            <h2 className="font-display text-2xl font-normal text-ink sm:text-3xl">{t('aiGen.title')}</h2>
            <p className="max-w-xl text-sm text-charcoal sm:text-base">{t('aiGen.signInRequired')}</p>
          </div>
          <Button to="/login" variant="primary" className="w-full shrink-0 sm:w-auto">
            {t('nav.signIn')}
            <Icon name="arrowRight" className="size-4" />
          </Button>
        </div>
      </section>
    )
  }

  const Renderer = scenario?.type === 'fake-website' ? FakeWebsiteRenderer : PhishingRenderer

  return (
    <section className="space-y-6 rounded-xl border border-hairline-strong bg-surface-card p-6 sm:p-7">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1.5">
          <p className="inline-flex items-center gap-2 font-mono text-xs uppercase tracking-[0.05em] text-mute">
            <Icon name="sparkle" className="size-3.5 text-ink" />
            {t('aiGen.eyebrow')}
          </p>
          <h2 className="font-display text-2xl font-normal text-ink sm:text-3xl">{t('aiGen.title')}</h2>
          <p className="max-w-2xl text-sm text-charcoal sm:text-base">{t('aiGen.intro')}</p>
        </div>
        {scenario && <Badge variant="info">{t('aiGen.badge')}</Badge>}
      </div>

      {/* Controls */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="space-y-1.5">
          <label htmlFor="ai-gen-module" className="block font-mono text-xs uppercase tracking-[0.05em] text-mute">
            {t('aiGen.moduleLabel')}
          </label>
          <select
            id="ai-gen-module"
            value={simulationId}
            disabled={busy}
            onChange={(e) => setSimulationId(e.target.value)}
            className="h-12 w-full rounded-lg border border-hairline-strong bg-surface-deep px-3.5 text-base text-ink focus:border-ink focus:outline-none"
          >
            {MODULES.map((m) => (
              <option key={m} value={m}>
                {t(`simulations.${m}.title`)}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="ai-gen-topic" className="block font-mono text-xs uppercase tracking-[0.05em] text-mute">
            {t('aiGen.topicLabel')}
          </label>
          <select
            id="ai-gen-topic"
            value={topic}
            disabled={busy}
            onChange={(e) => setTopic(e.target.value)}
            className="h-12 w-full rounded-lg border border-hairline-strong bg-surface-deep px-3.5 text-base text-ink focus:border-ink focus:outline-none"
          >
            {TOPICS.map((tp) => (
              <option key={tp} value={tp}>
                {t(`aiGen.topic_${tp}`)}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-end">
          <Button type="button" disabled={busy} onClick={handleGenerate} className="w-full">
            <Icon name="sparkle" className="size-4" />
            {busy ? t('aiGen.generating') : t('aiGen.generateButton')}
          </Button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-lg border border-signal/60 bg-signal-tint px-4 py-3 text-sm text-ink"
        >
          <Icon name="warning" className="mt-0.5 size-4 shrink-0 text-signal" />
          <span>{error}</span>
        </div>
      )}

      {/* Live playable generated scenario */}
      {scenario && (
        <div className="motion-safe:animate-fade-in space-y-6 border-t border-hairline pt-6">
          <h3 className="font-display text-2xl font-normal text-ink sm:text-3xl">{scenario.title}</h3>

          <Renderer
            key={scenario.id}
            scenario={scenario}
            onAnswer={(res) => setAnswerResult((prev) => prev ?? res)}
          />

          {answerResult && (
            <div className="space-y-5">
              <FeedbackBanner points={answerResult.points} message={answerResult.feedback} />

              <div className="rounded-xl border border-hairline-strong bg-surface-deep p-5 space-y-3">
                <p className="font-mono text-xs uppercase tracking-[0.05em] text-mute">
                  {t('resultScreen.tipsHeading')}
                </p>
                <ol className="space-y-2.5">
                  {scenario.tips.map((tip, idx) => (
                    <li key={idx} className="flex items-start gap-3 text-sm leading-relaxed text-body sm:text-base">
                      <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center bg-primary font-mono text-xs font-medium text-primary-on">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <span>{tip}</span>
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  )
}
