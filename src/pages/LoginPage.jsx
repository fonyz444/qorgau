import { useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import Icon from '../components/Icon.jsx'
import Button from '../components/ui/Button.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { useLocale } from '../context/LocaleContext.jsx'

export default function LoginPage() {
  const { user, loading, isAuthConfigured, sendEmailCode, verifyEmailCode, signInWithGoogle } = useAuth()
  const { t } = useLocale()
  const location = useLocation()
  const navigate = useNavigate()

  const redirectTo = location.state?.from || '/progress'

  const [step, setStep] = useState('email') // 'email' | 'code'
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  if (!loading && user) {
    return <Navigate to={redirectTo} replace />
  }

  async function handleSendCode(e) {
    e.preventDefault()
    if (!email.trim()) return
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await sendEmailCode(email)
      setStep('code')
      setNotice(t('auth.codeSentNotice'))
    } catch (err) {
      setError(err?.message || 'Failed to send code')
    } finally {
      setBusy(false)
    }
  }

  async function handleVerifyCode(e) {
    e.preventDefault()
    if (!code.trim()) return
    setBusy(true)
    setError('')
    try {
      await verifyEmailCode(email, code)
      navigate(redirectTo, { replace: true })
    } catch (err) {
      setError(err?.message || 'Invalid or expired code')
    } finally {
      setBusy(false)
    }
  }

  async function handleResend() {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await sendEmailCode(email)
      setNotice(t('auth.codeSentNotice'))
    } catch (err) {
      setError(err?.message || 'Failed to resend code')
    } finally {
      setBusy(false)
    }
  }

  async function handleGoogle() {
    setBusy(true)
    setError('')
    try {
      await signInWithGoogle()
    } catch (err) {
      setError(err?.message || 'Google sign-in failed')
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto max-w-md space-y-6">
      <div>
        <p className="font-mono text-xs uppercase tracking-[0.06em] text-mute">{t('auth.eyebrow')}</p>
        <h1 className="mt-2 font-display text-4xl font-normal leading-none tracking-[-0.01em] text-ink">
          {t('auth.title')}
        </h1>
        <p className="mt-3 text-charcoal">{t('auth.intro')}</p>
      </div>

      <div className="rounded-xl border border-hairline-strong bg-surface-card p-6 space-y-6">
        {!isAuthConfigured ? (
          <p className="rounded-lg border border-hairline-strong bg-surface-elevated p-4 text-sm text-charcoal">
            {t('auth.notConfigured')}
          </p>
        ) : (
          <>
            {error && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-lg border border-signal/60 bg-signal-tint px-4 py-3 text-sm text-ink"
              >
                <Icon name="warning" className="mt-0.5 size-4 shrink-0 text-signal" />
                <span>{error}</span>
              </div>
            )}

            {notice && !error && (
              <div
                role="status"
                className="flex items-start gap-2.5 rounded-lg border border-safe/60 bg-safe-tint px-4 py-3 text-sm text-ink"
              >
                <Icon name="check" className="mt-0.5 size-4 shrink-0 text-safe" />
                <span>{notice}</span>
              </div>
            )}

            {step === 'email' ? (
              <form onSubmit={handleSendCode} className="space-y-4">
                <div className="space-y-1.5">
                  <label htmlFor="auth-email" className="block font-mono text-xs uppercase tracking-[0.05em] text-mute">
                    {t('auth.emailLabel')}
                  </label>
                  <input
                    id="auth-email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={t('auth.emailPlaceholder')}
                    disabled={busy}
                    className="h-12 w-full rounded-lg border border-hairline-strong bg-surface-deep px-3.5 text-base text-ink placeholder:text-stone focus:border-ink focus:outline-none"
                  />
                </div>
                <Button type="submit" disabled={busy || !email.trim()} className="w-full">
                  <Icon name="mail" className="size-4" />
                  {busy ? t('auth.sending') : t('auth.sendCode')}
                </Button>
              </form>
            ) : (
              <form onSubmit={handleVerifyCode} className="space-y-4">
                <p className="text-sm text-charcoal">{t('auth.codePrompt', { email })}</p>
                <div className="space-y-1.5">
                  <label htmlFor="auth-code" className="block font-mono text-xs uppercase tracking-[0.05em] text-mute">
                    {t('auth.codeLabel')}
                  </label>
                  <input
                    id="auth-code"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={8}
                    required
                    value={code}
                    onChange={(e) => setCode(e.target.value.replace(/\s+/g, ''))}
                    placeholder={t('auth.codePlaceholder')}
                    disabled={busy}
                    className="h-12 w-full rounded-lg border border-hairline-strong bg-surface-deep px-3.5 font-mono text-lg tracking-[0.25em] text-ink placeholder:text-stone focus:border-ink focus:outline-none"
                  />
                </div>
                <Button type="submit" disabled={busy || code.trim().length < 6} className="w-full">
                  {busy ? t('auth.verifying') : t('auth.verifyCode')}
                </Button>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs font-mono uppercase tracking-[0.04em]">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleResend}
                    className="text-mute transition-colors hover:text-ink disabled:opacity-40"
                  >
                    {t('auth.resendCode')}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setStep('email')
                      setCode('')
                      setError('')
                      setNotice('')
                    }}
                    className="text-mute transition-colors hover:text-ink disabled:opacity-40"
                  >
                    {t('auth.changeEmail')}
                  </button>
                </div>
              </form>
            )}

            <div className="relative flex items-center gap-3">
              <span className="h-px flex-1 bg-hairline-strong" />
              <span className="font-mono text-[11px] uppercase tracking-[0.05em] text-mute">
                {t('auth.orContinueWith')}
              </span>
              <span className="h-px flex-1 bg-hairline-strong" />
            </div>

            <Button type="button" variant="secondary" disabled={busy} onClick={handleGoogle} className="w-full">
              {t('auth.googleButton')}
            </Button>
          </>
        )}
      </div>

      <p className="text-center">
        <Link
          to="/simulations"
          className="font-mono text-xs uppercase tracking-[0.04em] text-mute transition-colors hover:text-ink"
        >
          {t('auth.continueAsGuest')}
        </Link>
      </p>
    </div>
  )
}
