import { useEffect, useState } from 'react'
import Icon from '../components/Icon.jsx'
import Badge from '../components/ui/Badge.jsx'
import Button from '../components/ui/Button.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import { apiFetch } from '../lib/api.js'
import { redactPII } from '../lib/pii.js'

const PRESET_EXAMPLES = {
  kk: [
    {
      labelKey: 'checker.presetBank',
      text: 'Kaspi.kz: Күмәнді аударымға байланысты картаңыз уақытша БҰҒАТТАЛДЫ. 30 минут ішінде мына сілтеме арқылы карта нөмірі мен CVV-кодты растаңыз: kaspi-kz.verify-card.net/unlock',
    },
    {
      labelKey: 'checker.presetDelivery',
      text: 'Сәлеметсіз бе! Қазпошта курьерімін. Атыңызға келген сәлемдемені жеткізу үшін 450 ₸ төлемді растап, 1414-тен келген SMS-кодты жазып жіберіңіз: kazpost-pay.online/order',
    },
    {
      labelKey: 'checker.presetEgov',
      text: 'Құрметті азамат! Мемлекеттік бағдарлама бойынша сізге 85 000 ₸ өтемақы тағайындалды. Бүгін 23:59-ға дейін egov-payout-kz.com сайтында ЖСН мен банк картаңызды енгізіңіз.',
    },
  ],
  ru: [
    {
      labelKey: 'checker.presetBank',
      text: 'Kaspi.kz: Ваша карта временно ЗАБЛОКИРОВАНА из-за подозрительного перевода. Подтвердите номер карты и CVV в течение 30 минут по ссылке: kaspi-kz.verify-card.net/unlock',
    },
    {
      labelKey: 'checker.presetDelivery',
      text: 'Здравствуйте! Курьер Казпочты. Для доставки посылки оплатите сбор 450 ₸ по ссылке kazpost-pay.online/order и напишите SMS-код от 1414.',
    },
    {
      labelKey: 'checker.presetEgov',
      text: 'Уважаемый гражданин! Вам назначена компенсация 85 000 ₸. До 23:59 сегодня укажите ИИН, пароль eGov и данные карты на сайте egov-payout-kz.com.',
    },
  ],
  en: [
    {
      labelKey: 'checker.presetBank',
      text: 'Kaspi.kz: Your card has been temporarily BLOCKED due to a suspicious transfer. Confirm your card number and CVV within 30 minutes at: kaspi-kz.verify-card.net/unlock',
    },
    {
      labelKey: 'checker.presetDelivery',
      text: 'Hello! Kazpost courier here. To receive your parcel today, pay the 450 ₸ fee at kazpost-pay.online/order and reply with the SMS code from 1414.',
    },
    {
      labelKey: 'checker.presetEgov',
      text: 'Dear citizen! You are eligible for an 85,000 ₸ state payout. Enter your IIN, eGov password and card details before 23:59 at egov-payout-kz.com.',
    },
  ],
}

function renderHighlightedEvidence(text, quotes) {
  const validQuotes = [...new Set((quotes ?? []).map((q) => q?.trim()).filter((q) => q && q.length >= 3))]
  if (validQuotes.length === 0) return text

  // Sort longest quotes first to avoid splitting inside bigger matches.
  validQuotes.sort((a, b) => b.length - a.length)
  const escaped = validQuotes.map((q) => q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  const regex = new RegExp(`(${escaped.join('|')})`, 'gi')
  const parts = text.split(regex)

  return parts.map((part, idx) => {
    const isMatch = validQuotes.some((q) => q.toLowerCase() === part.toLowerCase())
    return isMatch ? (
      <mark key={idx} className="q-sus bg-transparent">
        {part}
      </mark>
    ) : (
      <span key={idx}>{part}</span>
    )
  })
}

export default function ScamCheckerPage() {
  const { locale, t } = useLocale()
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState(null)
  const [history, setHistory] = useState([])

  useEffect(() => {
    let cancelled = false
    apiFetch('/api/ai/check-scam')
      .then((data) => {
        if (!cancelled && Array.isArray(data?.history)) {
          setHistory(data.history)
        }
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [])

  async function handleInspect(e) {
    e?.preventDefault()
    const cleaned = redactPII(text.trim())
    if (cleaned.length < 5) return

    setBusy(true)
    setError('')
    try {
      const data = await apiFetch('/api/ai/check-scam', {
        method: 'POST',
        body: { text: cleaned, locale },
        timeoutMs: 25000,
      })
      setResult(data)
      setHistory((prev) => [
        {
          id: data.id,
          locale,
          inputText: data.sanitizedText || cleaned,
          verdict: data.verdict,
          riskScore: data.riskScore,
          analysis: data,
          createdAt: data.createdAt || new Date().toISOString(),
        },
        ...prev.filter((item) => item.id !== data.id).slice(0, 4),
      ])
    } catch (err) {
      setError(err?.message || t('checker.errorGeneric'))
    } finally {
      setBusy(false)
    }
  }

  const presets = PRESET_EXAMPLES[locale] ?? PRESET_EXAMPLES.kk

  const tone =
    result?.verdict === 'scam'
      ? {
          badge: 'danger',
          label: t('checker.verdictScam'),
          border: 'border-signal/55',
          scoreColor: 'text-signal',
          bar: 'bg-signal',
        }
      : result?.verdict === 'suspicious'
        ? {
            badge: 'info',
            label: t('checker.verdictSuspicious'),
            border: 'border-hairline-strong',
            scoreColor: 'text-ink',
            bar: 'bg-ink',
          }
        : {
            badge: 'success',
            label: t('checker.verdictSafe'),
            border: 'border-safe/55',
            scoreColor: 'text-safe',
            bar: 'bg-safe',
          }

  return (
    <div className="space-y-10">
      <div>
        <p className="inline-flex items-center gap-2 font-mono text-xs uppercase tracking-[0.06em] text-mute">
          <Icon name="sparkle" className="size-3.5 text-ink" />
          {t('checker.eyebrow')}
        </p>
        <h1 className="mt-2 font-display text-4xl font-normal leading-none tracking-[-0.01em] text-ink sm:text-5xl">
          {t('checker.title')}
        </h1>
        <p className="mt-4 max-w-2xl text-charcoal">{t('checker.intro')}</p>
      </div>

      {/* Input form + demo presets */}
      <form
        onSubmit={handleInspect}
        className="space-y-5 rounded-xl border border-hairline-strong bg-surface-card p-5 sm:p-7"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label htmlFor="scam-input" className="font-mono text-xs uppercase tracking-[0.05em] text-mute">
            {t('checker.inputLabel')}
          </label>
          <span className="font-mono text-xs text-ash">{text.length} / 2500</span>
        </div>

        <textarea
          id="scam-input"
          rows={5}
          maxLength={2500}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={t('checker.inputPlaceholder')}
          disabled={busy}
          className="w-full rounded-lg border border-hairline-strong bg-surface-deep p-4 text-base leading-relaxed text-ink placeholder:text-stone focus:border-ink focus:outline-none"
        />

        <div className="space-y-2">
          <p className="font-mono text-[11px] uppercase tracking-[0.05em] text-mute">{t('checker.presetsLabel')}</p>
          <div className="flex flex-wrap gap-2">
            {presets.map((preset) => (
              <button
                key={preset.labelKey}
                type="button"
                disabled={busy}
                onClick={() => {
                  setText(preset.text)
                  setError('')
                }}
                className="rounded-lg border border-hairline-strong bg-surface-elevated px-3 py-1.5 font-mono text-xs text-body transition-colors hover:border-mute hover:text-ink disabled:opacity-40"
              >
                {t(preset.labelKey)}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-3 border-t border-hairline pt-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-center gap-2 text-xs text-ash">
            <Icon name="lock" className="size-3.5 shrink-0 text-mute" />
            {t('checker.piiNotice')}
          </p>
          <div className="flex gap-2.5">
            {text.length > 0 && (
              <Button
                type="button"
                variant="secondary"
                disabled={busy}
                onClick={() => {
                  setText('')
                  setResult(null)
                  setError('')
                }}
              >
                {t('checker.clearButton')}
              </Button>
            )}
            <Button type="submit" disabled={busy || text.trim().length < 5}>
              <Icon name="search" className="size-4" />
              {busy ? t('checker.analyzing') : t('checker.analyzeButton')}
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
      </form>

      {/* Forensic Analysis Result */}
      {result && (
        <section
          aria-labelledby="checker-verdict-heading"
          className={`motion-safe:animate-fade-in space-y-6 rounded-xl border bg-surface-card p-6 sm:p-8 ${tone.border}`}
        >
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2.5">
                <Badge variant={tone.badge}>{tone.label}</Badge>
                {result.impersonatedEntity && (
                  <span className="rounded-full border border-hairline-strong bg-surface-elevated px-3 py-1 font-mono text-xs text-mute">
                    {t('checker.impersonating', { entity: result.impersonatedEntity })}
                  </span>
                )}
              </div>
              <h2
                id="checker-verdict-heading"
                className="font-display text-2xl font-normal leading-snug text-ink sm:text-3xl"
              >
                {result.headline}
              </h2>
            </div>

            <div className="shrink-0 text-left sm:text-right">
              <p className="font-mono text-xs uppercase tracking-[0.05em] text-mute">{t('checker.riskScoreLabel')}</p>
              <p className={`mt-1 font-display text-4xl font-normal leading-none sm:text-5xl ${tone.scoreColor}`}>
                {result.riskScore} / 100
              </p>
            </div>
          </div>

          <div
            className="h-1.5 w-full overflow-hidden rounded-full bg-surface-elevated"
            role="progressbar"
            aria-valuenow={result.riskScore}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={t('checker.riskScoreLabel')}
          >
            <div className={`h-full rounded-full transition-all duration-500 ${tone.bar}`} style={{ width: `${result.riskScore}%` }} />
          </div>

          {/* Highlighted inspected text */}
          <div className="space-y-2">
            <p className="font-mono text-xs uppercase tracking-[0.05em] text-mute">{t('checker.evidenceHeading')}</p>
            <div className="rounded-lg border border-hairline-strong bg-surface-deep p-4 font-mono text-sm leading-relaxed whitespace-pre-wrap text-body">
              {renderHighlightedEvidence(
                result.sanitizedText || text,
                result.redFlags?.map((f) => f.quote),
              )}
            </div>
          </div>

          {/* Red flags breakdown */}
          <div className="space-y-3">
            <h3 className="font-mono text-xs uppercase tracking-[0.05em] text-mute">
              {t('checker.redFlagsHeading', { count: result.redFlags?.length ?? 0 })}
            </h3>
            {!result.redFlags || result.redFlags.length === 0 ? (
              <p className="rounded-lg border border-safe/50 bg-safe-tint p-4 text-sm text-ink">
                {t('checker.noRedFlags')}
              </p>
            ) : (
              <ul className="space-y-2.5">
                {result.redFlags.map((flag, idx) => (
                  <li
                    key={`${flag.label}-${idx}`}
                    className="rounded-lg border border-signal/45 bg-signal-tint p-4 space-y-1.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-medium text-ink">{flag.label}</p>
                      {flag.quote && (
                        <code className="rounded bg-surface-deep px-2 py-0.5 font-mono text-xs text-signal">
                          “{flag.quote}”
                        </code>
                      )}
                    </div>
                    <p className="text-sm leading-relaxed text-body sm:text-base">{flag.explanation}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Recommended actions */}
          {Array.isArray(result.safeActions) && result.safeActions.length > 0 && (
            <div className="space-y-3 border-t border-hairline pt-5">
              <h3 className="font-display text-xl font-normal text-ink sm:text-2xl">{t('checker.actionsHeading')}</h3>
              <ol className="space-y-3">
                {result.safeActions.map((action, idx) => (
                  <li key={idx} className="flex items-start gap-3.5 text-base leading-relaxed text-body">
                    <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center bg-primary font-mono text-xs font-medium text-primary-on">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <span>{action}</span>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </section>
      )}

      {/* Recent history */}
      {history.length > 0 && (
        <section aria-labelledby="checker-history-heading" className="space-y-3">
          <h2 id="checker-history-heading" className="font-display text-2xl font-normal text-ink">
            {t('checker.historyHeading')}
          </h2>
          <ul className="space-y-2.5">
            {history.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => {
                    setText(item.inputText)
                    setResult({
                      id: item.id,
                      sanitizedText: item.inputText,
                      ...item.analysis,
                    })
                    window.scrollTo({ top: 0, behavior: 'smooth' })
                  }}
                  className="flex w-full items-center justify-between gap-4 rounded-xl border border-hairline-strong bg-surface-card px-4 py-3.5 text-left transition-colors hover:border-mute hover:bg-surface-elevated"
                >
                  <p className="min-w-0 flex-1 truncate font-mono text-xs text-body sm:text-sm">{item.inputText}</p>
                  <div className="flex shrink-0 items-center gap-2.5">
                    <Badge
                      variant={
                        item.verdict === 'scam' ? 'danger' : item.verdict === 'suspicious' ? 'info' : 'success'
                      }
                    >
                      {item.riskScore}/100
                    </Badge>
                  </div>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
