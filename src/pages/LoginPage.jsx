import { useState } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import Icon from '../components/Icon.jsx'
import Button from '../components/ui/Button.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { useLocale } from '../context/LocaleContext.jsx'

const MIN_PASSWORD_LENGTH = 8

function mapAuthError(err, t) {
  const msg = String(err?.message || '').toLowerCase()
  if (msg.includes('invalid login credentials')) return t('auth.errorInvalidCredentials')
  if (msg.includes('email not confirmed')) return t('auth.errorEmailNotConfirmed')
  if (msg.includes('user already registered') || msg.includes('already been registered')) {
    return t('auth.errorAlreadyRegistered')
  }
  if (msg.includes('rate limit') || msg.includes('too many requests')) {
    return t('auth.errorRateLimited')
  }
  return err?.message || t('auth.errorGeneric')
}

export default function LoginPage() {
  const { user, loading, isAuthConfigured, signInWithPassword, signUpWithPassword, signInWithGoogle } = useAuth()
  const { t } = useLocale()
  const location = useLocation()
  const navigate = useNavigate()

  const rawFrom = location.state?.from
  const redirectTo =
    typeof rawFrom === 'string' && rawFrom.startsWith('/') && !rawFrom.startsWith('//')
      ? rawFrom
      : '/account'
  const wasAuthRequired = Boolean(location.state?.authRequired)
  const defaultMode =
    location.state?.initialMode === 'signin'
      ? 'signin'
      : location.state?.initialMode === 'signup' || wasAuthRequired
        ? 'signup'
        : 'signin'

  const [mode, setMode] = useState(defaultMode) // 'signin' | 'signup'
  const [displayName, setDisplayName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  if (!loading && user) {
    return <Navigate to={redirectTo} replace />
  }

  function switchMode(nextMode) {
    setMode(nextMode)
    setError('')
    setNotice('')
    setPassword('')
    setConfirmPassword('')
  }

  async function handleSignIn(e) {
    e.preventDefault()
    const formData = new FormData(e.currentTarget)
    const submittedEmail = String(formData.get('email') ?? email).trim()
    const submittedPassword = String(formData.get('password') ?? password)

    if (!submittedEmail || !submittedPassword) {
      setError(t('auth.errorFillFields'))
      return
    }

    setBusy(true)
    setError('')
    setNotice('')
    try {
      await signInWithPassword(submittedEmail, submittedPassword)
      navigate(redirectTo, { replace: true })
    } catch (err) {
      setError(mapAuthError(err, t))
    } finally {
      setBusy(false)
    }
  }

  async function handleSignUp(e) {
    e.preventDefault()
    const formData = new FormData(e.currentTarget)
    const submittedName = String(formData.get('displayName') ?? displayName).trim()
    const submittedEmail = String(formData.get('email') ?? email).trim()
    const submittedPassword = String(formData.get('password') ?? password)
    const submittedConfirm = String(formData.get('confirmPassword') ?? confirmPassword)

    if (!submittedEmail || !submittedPassword) {
      setError(t('auth.errorFillFields'))
      return
    }
    if (submittedPassword.length < MIN_PASSWORD_LENGTH) {
      setError(t('auth.errorPasswordTooShort', { min: MIN_PASSWORD_LENGTH }))
      return
    }
    if (submittedPassword !== submittedConfirm) {
      setError(t('auth.errorPasswordMismatch'))
      return
    }

    setBusy(true)
    setError('')
    setNotice('')
    try {
      const data = await signUpWithPassword({
        email: submittedEmail,
        password: submittedPassword,
        displayName: submittedName,
      })

      if (data?.session) {
        navigate(redirectTo, { replace: true })
        return
      }

      // Supabase returns an empty identities array when the email is already registered.
      if (data?.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        setError(t('auth.errorAlreadyRegistered'))
        return
      }

      setEmail(submittedEmail)
      setPassword('')
      setConfirmPassword('')
      setMode('signin')
      setNotice(t('auth.signupConfirmEmailNotice', { email: submittedEmail }))
    } catch (err) {
      setError(mapAuthError(err, t))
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
      setError(err?.message || t('auth.errorGeneric'))
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto max-w-md space-y-6">
      <div>
        <p className="font-mono text-xs uppercase tracking-[0.06em] text-mute">{t('auth.eyebrow')}</p>
        <h1 className="mt-2 font-display text-4xl font-normal leading-none tracking-[-0.01em] text-ink">
          {mode === 'signin' ? t('auth.title') : t('auth.signupTitle')}
        </h1>
        <p className="mt-3 text-charcoal">{t('auth.intro')}</p>
      </div>

      <div className="space-y-6 rounded-xl border border-hairline-strong bg-surface-card p-6">
        {!isAuthConfigured ? (
          <p className="rounded-lg border border-hairline-strong bg-surface-elevated p-4 text-sm text-charcoal">
            {t('auth.notConfigured')}
          </p>
        ) : (
          <>
            {/* Sign In / Sign Up mode switcher */}
            <div
              role="tablist"
              aria-label={t('auth.eyebrow')}
              className="grid grid-cols-2 gap-1 rounded-xl border border-hairline-strong bg-surface-deep p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'signin'}
                onClick={() => switchMode('signin')}
                className={`rounded-lg py-2 text-sm font-medium transition-colors ${
                  mode === 'signin' ? 'bg-primary text-primary-on' : 'text-mute hover:text-ink'
                }`}
              >
                {t('auth.tabSignIn')}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'signup'}
                onClick={() => switchMode('signup')}
                className={`rounded-lg py-2 text-sm font-medium transition-colors ${
                  mode === 'signup' ? 'bg-primary text-primary-on' : 'text-mute hover:text-ink'
                }`}
              >
                {t('auth.tabSignUp')}
              </button>
            </div>

            {wasAuthRequired && !error && !notice && (
              <div
                role="status"
                className="flex items-start gap-2.5 rounded-lg border border-hairline-strong bg-surface-elevated px-4 py-3 text-sm text-body"
              >
                <Icon name="shield" className="mt-0.5 size-4 shrink-0 text-safe" />
                <span>{t('auth.requiredForTrainingNotice')}</span>
              </div>
            )}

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

            {mode === 'signin' ? (
              <form onSubmit={handleSignIn} className="space-y-4">
                <div className="space-y-1.5">
                  <label htmlFor="auth-email" className="block font-mono text-xs uppercase tracking-[0.05em] text-mute">
                    {t('auth.emailLabel')}
                  </label>
                  <input
                    id="auth-email"
                    name="email"
                    type="email"
                    required
                    autoComplete="username"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={t('auth.emailPlaceholder')}
                    disabled={busy}
                    className="h-12 w-full rounded-lg border border-hairline-strong bg-surface-deep px-3.5 text-base text-ink placeholder:text-stone focus:border-ink focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="auth-password"
                      className="block font-mono text-xs uppercase tracking-[0.05em] text-mute"
                    >
                      {t('auth.passwordLabel')}
                    </label>
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="font-mono text-[11px] text-ash hover:text-ink"
                    >
                      {showPassword ? t('auth.hidePassword') : t('auth.showPassword')}
                    </button>
                  </div>
                  <input
                    id="auth-password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={t('auth.passwordPlaceholder')}
                    disabled={busy}
                    className="h-12 w-full rounded-lg border border-hairline-strong bg-surface-deep px-3.5 text-base text-ink placeholder:text-stone focus:border-ink focus:outline-none"
                  />
                </div>

                <Button type="submit" disabled={busy} className="w-full">
                  <Icon name="lock" className="size-4" />
                  {busy ? t('auth.signingIn') : t('auth.signInButton')}
                </Button>
              </form>
            ) : (
              <form onSubmit={handleSignUp} className="space-y-4">
                <div className="space-y-1.5">
                  <label htmlFor="auth-name" className="block font-mono text-xs uppercase tracking-[0.05em] text-mute">
                    {t('auth.nameLabel')}
                  </label>
                  <input
                    id="auth-name"
                    name="displayName"
                    type="text"
                    maxLength={40}
                    autoComplete="name"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder={t('auth.namePlaceholder')}
                    disabled={busy}
                    className="h-12 w-full rounded-lg border border-hairline-strong bg-surface-deep px-3.5 text-base text-ink placeholder:text-stone focus:border-ink focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="auth-signup-email"
                    className="block font-mono text-xs uppercase tracking-[0.05em] text-mute"
                  >
                    {t('auth.emailLabel')}
                  </label>
                  <input
                    id="auth-signup-email"
                    name="email"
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

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="auth-signup-password"
                      className="block font-mono text-xs uppercase tracking-[0.05em] text-mute"
                    >
                      {t('auth.passwordLabel')}
                    </label>
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="font-mono text-[11px] text-ash hover:text-ink"
                    >
                      {showPassword ? t('auth.hidePassword') : t('auth.showPassword')}
                    </button>
                  </div>
                  <input
                    id="auth-signup-password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={MIN_PASSWORD_LENGTH}
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={t('auth.passwordMinPlaceholder', { min: MIN_PASSWORD_LENGTH })}
                    disabled={busy}
                    className="h-12 w-full rounded-lg border border-hairline-strong bg-surface-deep px-3.5 text-base text-ink placeholder:text-stone focus:border-ink focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="auth-signup-confirm"
                    className="block font-mono text-xs uppercase tracking-[0.05em] text-mute"
                  >
                    {t('auth.confirmPasswordLabel')}
                  </label>
                  <input
                    id="auth-signup-confirm"
                    name="confirmPassword"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={MIN_PASSWORD_LENGTH}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder={t('auth.confirmPasswordPlaceholder')}
                    disabled={busy}
                    className="h-12 w-full rounded-lg border border-hairline-strong bg-surface-deep px-3.5 text-base text-ink placeholder:text-stone focus:border-ink focus:outline-none"
                  />
                </div>

                <Button type="submit" disabled={busy} className="w-full">
                  <Icon name="user" className="size-4" />
                  {busy ? t('auth.signingUp') : t('auth.signUpButton')}
                </Button>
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
    </div>
  )
}
