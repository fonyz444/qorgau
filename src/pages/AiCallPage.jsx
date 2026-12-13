import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import Icon from '../components/Icon.jsx'
import Badge from '../components/ui/Badge.jsx'
import Button from '../components/ui/Button.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import { useSpeech } from '../hooks/useSpeech.js'
import { AI_PERSONAS } from '../lib/aiPersonas.js'
import { apiFetch } from '../lib/api.js'

export default function AiCallPage() {
  const { locale, t } = useLocale()
  const [selectedPersonaId, setSelectedPersonaId] = useState(null)
  const [session, setSession] = useState(null)
  const [replyText, setReplyText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const endRef = useRef(null)

  const {
    muted,
    loadingAudio,
    speaking,
    listening,
    sttSupported,
    unlockAudio,
    speak,
    stopSpeaking,
    toggleMuted,
    startListening,
    stopListening,
  } = useSpeech({ locale, personaId: selectedPersonaId })

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }, [session?.turns?.length])

  async function startCall(personaId) {
    unlockAudio()
    setSelectedPersonaId(personaId)
    setBusy(true)
    setError('')
    setReplyText('')
    try {
      const data = await apiFetch('/api/ai/scam-call', {
        method: 'POST',
        body: { action: 'start', personaId, locale },
      })
      setSession(data)
      const firstLine = data?.turns?.[0]?.text
      if (firstLine) {
        speak(firstLine, { personaIdOverride: personaId })
      }
    } catch (err) {
      setError(err?.message || t('aiCall.errorGeneric'))
    } finally {
      setBusy(false)
    }
  }

  async function sendTurn({ hangUp = false } = {}) {
    if (!session || busy) return
    if (!hangUp && !replyText.trim()) return

    unlockAudio()
    stopSpeaking()
    stopListening()
    setBusy(true)
    setError('')

    const submittedText = hangUp ? '' : replyText.trim()
    if (!hangUp) setReplyText('')

    try {
      const data = await apiFetch('/api/ai/scam-call', {
        method: 'POST',
        body: {
          action: 'reply',
          sessionId: session.sessionId,
          userText: submittedText,
          hangUp,
          locale,
        },
        timeoutMs: 25000,
      })
      setSession(data)
      const latest = data?.turns?.[data.turns.length - 1]
      if (latest && latest.role === 'caller' && data.status === 'ongoing') {
        speak(latest.text, { personaIdOverride: session.personaId })
      }
    } catch (err) {
      if (!hangUp) setReplyText(submittedText)
      setError(err?.message || t('aiCall.errorGeneric'))
    } finally {
      setBusy(false)
    }
  }

  function resetToPicker() {
    stopSpeaking()
    stopListening()
    setSession(null)
    setSelectedPersonaId(null)
    setReplyText('')
    setError('')
  }

  function handleMicClick() {
    if (listening) {
      stopListening()
      return
    }
    startListening((transcript) => {
      setReplyText((prev) => (prev ? `${prev} ${transcript}` : transcript))
    })
  }

  // Screen 1: Persona selection
  if (!session) {
    return (
      <div className="space-y-8">
        <div>
          <Link
            to="/simulations"
            className="inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-[0.04em] text-mute transition-colors hover:text-ink"
          >
            <Icon name="arrowLeft" className="size-4" />
            {t('shell.allSimulations')}
          </Link>
          <p className="mt-4 inline-flex items-center gap-2 font-mono text-xs uppercase tracking-[0.06em] text-mute">
            <Icon name="sparkle" className="size-3.5 text-signal" />
            {t('aiCall.eyebrow')}
          </p>
          <h1 className="mt-2 font-display text-4xl font-normal leading-none tracking-[-0.01em] text-ink sm:text-5xl">
            {t('aiCall.title')}
          </h1>
          <p className="mt-4 max-w-2xl text-charcoal">{t('aiCall.intro')}</p>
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

        <ul className="grid gap-4 sm:grid-cols-2 sm:gap-6">
          {AI_PERSONAS.map((persona, idx) => (
            <li key={persona.id}>
              <button
                type="button"
                disabled={busy}
                onClick={() => startCall(persona.id)}
                className="group flex h-full w-full flex-col justify-between rounded-xl border border-hairline-strong bg-surface-card p-5 text-left transition-colors hover:border-mute hover:bg-surface-elevated disabled:opacity-50 sm:p-6"
              >
                <div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-mono text-xs uppercase tracking-[0.04em] text-mute">
                      {t('aiCall.personaCase', { number: idx + 1 })}
                    </span>
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-hairline-strong bg-surface-elevated text-ink">
                      <Icon name={persona.icon} className="size-5" />
                    </span>
                  </div>
                  <p className="mt-3 font-mono text-xs text-signal">
                    {persona.callerName[locale] ?? persona.callerName.kk}
                  </p>
                  <h2 className="mt-1 font-display text-2xl font-normal leading-tight text-ink">
                    {persona.title[locale] ?? persona.title.kk}
                  </h2>
                  <p className="mt-2.5 text-sm leading-relaxed text-charcoal sm:text-base">
                    {persona.description[locale] ?? persona.description.kk}
                  </p>
                </div>

                <div className="mt-6 flex items-center justify-between border-t border-hairline pt-4">
                  <span className="font-mono text-xs text-ash">{persona.callerNumber}</span>
                  <span className="inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-[0.04em] text-ink">
                    {busy && selectedPersonaId === persona.id ? t('aiCall.connecting') : t('aiCall.startCall')}
                    <Icon name="arrowRight" className="size-4 transition-transform group-hover:translate-x-1" />
                  </span>
                </div>
              </button>
            </li>
          ))}
        </ul>
      </div>
    )
  }

  // Screen 2: Active call & post-call debrief
  const finished = session.status !== 'ongoing'

  return (
    <div className="space-y-7">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={resetToPicker}
          className="inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-[0.04em] text-mute transition-colors hover:text-ink"
        >
          <Icon name="arrowLeft" className="size-4" />
          {t('aiCall.chooseAnother')}
        </button>

        <span className="inline-flex items-center gap-1.5 rounded-full border border-hairline-strong bg-surface-elevated px-3 py-1 font-mono text-xs uppercase tracking-[0.04em] text-mute">
          <Icon name="sparkle" className="size-3.5 text-signal" />
          {t('aiCall.liveBadge')}
        </span>
      </div>

      {/* Phone call frame */}
      <div className="overflow-hidden rounded-xl border border-hairline-strong bg-surface-card">
        {/* Call header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-hairline bg-surface-deep px-4 py-4 sm:px-5">
          <div className="flex min-w-0 items-center gap-3">
            <span
              className={`flex size-10 shrink-0 items-center justify-center rounded-full border ${
                finished
                  ? session.status === 'safe'
                    ? 'border-safe bg-safe-tint text-safe'
                    : 'border-signal bg-signal-tint text-signal'
                  : speaking
                    ? 'border-signal bg-signal-tint text-signal animate-pulse'
                    : 'border-hairline-strong bg-surface-elevated text-ink'
              }`}
            >
              <Icon name="phone" className="size-4" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-base font-medium leading-tight text-ink">{session.callerName}</p>
              <p className="mt-0.5 truncate font-mono text-xs text-mute">
                {session.callerNumber} · {t('aiCall.turnCounter', { current: session.userTurnCount, max: session.maxTurns })}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={toggleMuted}
              aria-pressed={!muted}
              title={muted ? t('aiCall.unmuteVoice') : t('aiCall.muteVoice')}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-hairline-strong bg-surface-elevated px-3 py-1.5 font-mono text-xs uppercase tracking-[0.04em] text-ink transition-colors hover:border-mute"
            >
              <Icon name={muted ? 'volumeOff' : 'volume'} className="size-4" />
              <span className="hidden sm:inline">
                {muted ? t('aiCall.voiceOff') : loadingAudio ? '…' : t('aiCall.voiceOn')}
              </span>
            </button>

            {!finished ? (
              <Button
                type="button"
                variant="danger"
                disabled={busy}
                onClick={() => sendTurn({ hangUp: true })}
                className="min-h-10 px-3.5 py-1.5 text-sm"
              >
                <Icon name="phoneOff" className="size-4" />
                {t('aiCall.hangUp')}
              </Button>
            ) : session.status === 'safe' ? (
              <Badge variant="success">
                <Icon name="check" className="size-3.5" />
                {t('scamCall.statusSafe')}
              </Badge>
            ) : (
              <Badge variant="danger">
                <Icon name="warning" className="size-3.5" />
                {t('scamCall.statusScammed')}
              </Badge>
            )}
          </div>
        </div>

        {/* Transcript */}
        <div role="log" aria-live="polite" className="max-h-[60vh] space-y-5 overflow-y-auto bg-surface-card p-4 sm:p-6">
          {session.turns.map((turn) => {
            if (turn.role === 'caller') {
              return (
                <div key={turn.id} className="motion-safe:animate-fade-in flex flex-col items-start">
                  <div className="mb-1.5 flex items-center gap-2">
                    <span className="font-mono text-[11px] uppercase tracking-[0.05em] text-mute">
                      {t('scamCall.callerLabel')}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        unlockAudio()
                        speak(turn.text, { force: true, personaIdOverride: session.personaId })
                      }}
                      className="inline-flex items-center gap-1 font-mono text-[11px] uppercase tracking-[0.04em] text-ash transition-colors hover:text-ink"
                    >
                      <Icon name="volume" className="size-3" />
                      {t('aiCall.listenAgain')}
                    </button>
                  </div>
                  <div className="max-w-xl rounded-xl rounded-tl-xs border border-hairline bg-surface-elevated px-4 py-3 text-base leading-relaxed text-body">
                    {turn.text}
                  </div>
                </div>
              )
            }

            if (turn.role === 'user') {
              const safe = turn.assessment?.isSafe
              return (
                <div key={turn.id} className="motion-safe:animate-fade-in space-y-3">
                  <div className="flex flex-col items-end">
                    <span className="mb-1.5 font-mono text-[11px] uppercase tracking-[0.05em] text-mute">
                      {t('scamCall.youLabel')}
                    </span>
                    <div className="max-w-xl rounded-xl rounded-tr-xs border border-ink/35 bg-ink-tint px-4 py-3 text-base leading-relaxed text-ink">
                      {turn.text}
                    </div>
                  </div>

                  {turn.assessment && (
                    <div
                      className={`flex gap-3 rounded-lg border border-l-4 px-3.5 py-3 text-sm leading-relaxed sm:text-base ${
                        safe
                          ? 'border-safe/40 border-l-safe bg-safe-tint text-body'
                          : 'border-signal/45 border-l-signal bg-signal-tint text-body'
                      }`}
                    >
                      <span
                        className={`mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border bg-surface-card ${
                          safe ? 'border-safe text-safe' : 'border-signal text-signal'
                        }`}
                      >
                        <Icon name={safe ? 'check' : 'warning'} className="size-3" />
                      </span>
                      <div className="min-w-0 space-y-0.5">
                        <p className="font-mono text-xs uppercase tracking-[0.04em]">
                          <strong className={safe ? 'text-safe' : 'text-signal'}>
                            {t(safe ? 'scamCall.safeReply' : 'scamCall.riskyReply')}
                          </strong>
                          {turn.assessment.tactic ? ` · ${turn.assessment.tactic}` : ''}
                        </p>
                        <p>{turn.assessment.coachNote}</p>
                      </div>
                    </div>
                  )}
                </div>
              )
            }

            // Outcome narration
            return (
              <div
                key={turn.id}
                className={`motion-safe:animate-fade-in rounded-xl border p-4 sm:p-5 ${
                  turn.outcome === 'safe'
                    ? 'border-safe/50 bg-safe-tint text-body'
                    : 'border-signal/50 bg-signal-tint text-body'
                }`}
              >
                <p
                  className={`flex items-center gap-2.5 text-lg font-medium ${
                    turn.outcome === 'safe' ? 'text-safe' : 'text-signal'
                  }`}
                >
                  <span
                    className={`flex size-7 shrink-0 items-center justify-center rounded-full border bg-surface-card ${
                      turn.outcome === 'safe' ? 'border-safe text-safe' : 'border-signal text-signal'
                    }`}
                  >
                    <Icon name={turn.outcome === 'safe' ? 'check' : 'close'} className="size-4" />
                  </span>
                  {t(turn.outcome === 'safe' ? 'scamCall.outcomeSafeTitle' : 'scamCall.outcomeScammedTitle')}
                </p>
                <p className="mt-2 text-base leading-relaxed text-body">{turn.text}</p>
              </div>
            )
          })}
          <div ref={endRef} />
        </div>

        {/* Input bar while ongoing */}
        {!finished && (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              sendTurn({ hangUp: false })
            }}
            className="space-y-3 border-t border-hairline bg-surface-deep p-4 sm:px-5"
          >
            {error && (
              <p role="alert" className="text-sm text-signal">
                {error}
              </p>
            )}

            <div className="flex flex-col gap-2.5 sm:flex-row">
              <div className="flex min-w-0 flex-1 gap-2">
                <input
                  type="text"
                  maxLength={600}
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder={listening ? t('aiCall.listeningPlaceholder') : t('aiCall.replyPlaceholder')}
                  disabled={busy}
                  className="h-12 min-w-0 flex-1 rounded-lg border border-hairline-strong bg-surface-card px-3.5 text-base text-ink placeholder:text-stone focus:border-ink focus:outline-none"
                />
                {sttSupported && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleMicClick}
                    aria-pressed={listening}
                    title={listening ? t('aiCall.stopMic') : t('aiCall.startMic')}
                    className={`inline-flex size-12 shrink-0 items-center justify-center rounded-lg border transition-colors ${
                      listening
                        ? 'border-signal bg-signal-tint text-signal animate-pulse'
                        : 'border-hairline-strong bg-surface-elevated text-ink hover:border-mute'
                    }`}
                  >
                    <Icon name="mic" className="size-5" />
                  </button>
                )}
              </div>

              <Button type="submit" disabled={busy || !replyText.trim()} className="sm:w-auto">
                {busy ? t('aiCall.sending') : t('aiCall.sendReply')}
                <Icon name="arrowRight" className="size-4" />
              </Button>
            </div>

            <p className="flex items-center gap-1.5 text-xs text-ash">
              <Icon name="lock" className="size-3.5 shrink-0 text-mute" />
              {t('aiCall.safetyNotice')}
            </p>
          </form>
        )}
      </div>

      {/* Final AI Coach Debrief */}
      {finished && session.debrief && (
        <section className="motion-safe:animate-fade-in space-y-6 rounded-xl border border-hairline-strong bg-surface-card p-6 sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="font-mono text-xs uppercase tracking-[0.06em] text-mute">{t('aiCall.debriefEyebrow')}</p>
              <h2 className="mt-1 font-display text-3xl font-normal text-ink sm:text-4xl">
                {t('aiCall.debriefHeading')}
              </h2>
            </div>
            <p
              className={`font-display text-4xl font-normal leading-none sm:text-5xl ${
                session.status === 'safe' ? 'text-safe' : 'text-signal'
              }`}
            >
              {session.debrief.score} / 30
            </p>
          </div>

          <p className="text-base leading-relaxed text-body sm:text-lg">{session.debrief.summary}</p>

          {session.debrief.mistakes?.length > 0 && (
            <div className="space-y-2.5">
              <h3 className="font-mono text-xs uppercase tracking-[0.05em] text-signal">
                {t('resultScreen.mistakesHeading')}
              </h3>
              <ul className="space-y-2">
                {session.debrief.mistakes.map((m, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-3 rounded-lg border border-signal/45 bg-signal-tint p-3.5 text-sm text-body sm:text-base"
                  >
                    <Icon name="warning" className="mt-0.5 size-4 shrink-0 text-signal" />
                    <span>{m}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="space-y-3 border-t border-hairline pt-5">
            <h3 className="font-display text-2xl font-normal text-ink">{t('resultScreen.tipsHeading')}</h3>
            <ol className="space-y-3">
              {session.debrief.tips.map((tip, idx) => (
                <li key={idx} className="flex items-start gap-3.5 text-base leading-relaxed text-body">
                  <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center bg-primary font-mono text-xs font-medium text-primary-on">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <span>{tip}</span>
                </li>
              ))}
            </ol>
          </div>

          <div className="flex flex-col gap-3 pt-2 sm:flex-row">
            <Button type="button" onClick={() => startCall(session.personaId)}>
              {t('aiCall.replayPersona')}
            </Button>
            <Button type="button" variant="secondary" onClick={resetToPicker}>
              {t('aiCall.chooseAnother')}
            </Button>
          </div>
        </section>
      )}
    </div>
  )
}
