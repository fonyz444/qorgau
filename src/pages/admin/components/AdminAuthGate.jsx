import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import Icon from '../../../components/Icon.jsx'
import Button from '../../../components/ui/Button.jsx'
import { useAuth } from '../../../context/AuthContext.jsx'

export function normalizeQrDataUri(raw) {
  if (typeof raw !== 'string' || !raw.trim()) return ''
  const trimmed = raw.trim()
  if (trimmed.startsWith('data:image/svg+xml;base64,')) return trimmed
  if (trimmed.startsWith('data:image/svg+xml')) {
    const commaIdx = trimmed.indexOf(',')
    if (commaIdx === -1) return ''
    const payload = trimmed.slice(commaIdx + 1)
    if (payload.startsWith('<')) {
      return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(payload)}`
    }
    return trimmed
  }
  if (trimmed.startsWith('<svg')) {
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(trimmed)}`
  }
  return ''
}

const LOGIN_REASON_MESSAGES = {
  missing_token: 'Войдите по паролю + 2FA (Google Authenticator) или через Google.',
  invalid_token: 'Сессия недействительна или истекла. Войдите заново.',
  session_revoked: 'Ваша сессия была отозвана. Выполните повторный вход.',
  admin_session_expired: 'Короткая админ-сессия истекла. Подтвердите вход заново.',
  google_oauth_required:
    'Вход по одноразовому коду из письма не подходит для админ-панели. Войдите по паролю + 2FA или через Google.',
}

const HARD_DENY_CODES = new Set(['admin_access_denied', 'admin_role_required', 'account_blocked'])

export default function AdminAuthGate({ user, errorCode, errorMessage, pathname, onSessionUpdated }) {
  const { signInWithPassword, signInWithGoogle, signOut, listMfaFactors, enrollTotp, verifyTotp } = useAuth()

  const [email, setEmail] = useState(user?.email || '')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [busy, setBusy] = useState(false)
  const [localError, setLocalError] = useState('')

  // 2FA state (used when server responds with `mfa_required`)
  const [mfaLoading, setMfaLoading] = useState(false)
  const [verifiedFactorId, setVerifiedFactorId] = useState(null)
  const [enrollData, setEnrollData] = useState(null)
  const [totpCode, setTotpCode] = useState('')
  const [copiedSecret, setCopiedSecret] = useState(false)

  const isMfaStep = Boolean(user && errorCode === 'mfa_required')
  const isHardDenied = Boolean(user && HARD_DENY_CODES.has(errorCode))

  useEffect(() => {
    if (!isMfaStep) return undefined
    let active = true

    async function loadMfaState() {
      setMfaLoading(true)
      setLocalError('')
      try {
        const factors = await listMfaFactors()
        if (!active) return
        const verifiedTotp = (factors?.totp ?? []).find((f) => f.status === 'verified')
        if (verifiedTotp) {
          setVerifiedFactorId(verifiedTotp.id)
          setEnrollData(null)
        } else {
          const enrolled = await enrollTotp('QORGAU Admin')
          if (!active) return
          setVerifiedFactorId(null)
          setEnrollData(enrolled)
        }
      } catch (err) {
        if (active) {
          setLocalError(err?.message || 'Не удалось инициализировать 2FA (TOTP).')
        }
      } finally {
        if (active) setMfaLoading(false)
      }
    }

    loadMfaState()
    return () => {
      active = false
    }
  }, [isMfaStep, listMfaFactors, enrollTotp])

  async function handlePasswordSubmit(e) {
    e.preventDefault()
    const formData = new FormData(e.currentTarget)
    const submittedEmail = String(formData.get('email') ?? email).trim()
    const submittedPassword = String(formData.get('password') ?? password)
    if (!submittedEmail || !submittedPassword) {
      setLocalError('Введите email и пароль.')
      return
    }
    setBusy(true)
    setLocalError('')
    try {
      await signInWithPassword(submittedEmail, submittedPassword)
      setPassword('')
      onSessionUpdated()
    } catch (err) {
      setLocalError(err?.message || 'Неверный email или пароль.')
    } finally {
      setBusy(false)
    }
  }

  async function handleVerifyTotp(e) {
    e.preventDefault()
    const targetFactorId = verifiedFactorId || enrollData?.id
    const clean = totpCode.replace(/\s+/g, '')
    if (!targetFactorId || clean.length !== 6) return

    setBusy(true)
    setLocalError('')
    try {
      await verifyTotp({ factorId: targetFactorId, code: clean })
      setTotpCode('')
      onSessionUpdated()
    } catch (err) {
      setLocalError(err?.message || 'Неверный 6-значный код. Проверьте время на телефоне и попробуйте снова.')
    } finally {
      setBusy(false)
    }
  }

  async function handleGoogleLogin() {
    setBusy(true)
    setLocalError('')
    try {
      await signInWithGoogle({ nextPath: pathname || '/admin', forceLogin: false })
    } catch (err) {
      setLocalError(err?.message || 'Не удалось запустить вход через Google.')
      setBusy(false)
    }
  }

  async function handleSwitchAccount() {
    setBusy(true)
    setLocalError('')
    try {
      await signOut()
      setEmail('')
      setPassword('')
      setTotpCode('')
      setVerifiedFactorId(null)
      setEnrollData(null)
    } finally {
      setBusy(false)
    }
  }

  async function handleCopySecret() {
    const secret = enrollData?.totp?.secret
    if (!secret) return
    try {
      await navigator.clipboard.writeText(secret)
      setCopiedSecret(true)
      setTimeout(() => setCopiedSecret(false), 2000)
    } catch {
      // ignore clipboard errors
    }
  }

  // View C: Hard denial (neutral wording — no internal allowlist/table names exposed)
  if (isHardDenied) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas px-4 q-glow-signal">
        <div className="w-full max-w-md space-y-6 rounded-2xl border border-hairline-strong bg-surface-card p-7">
          <div className="flex items-center gap-3">
            <span className="flex size-11 items-center justify-center rounded-xl border border-signal/50 bg-signal-tint text-signal">
              <Icon name="lock" className="size-5" />
            </span>
            <div>
              <p className="font-mono text-xs uppercase tracking-[0.06em] text-mute">QORGAU · ДОСТУП ОГРАНИЧЕН</p>
              <h1 className="mt-1 font-display text-2xl font-normal text-ink">Нет прав доступа</h1>
            </div>
          </div>

          <p className="text-sm leading-relaxed text-body">
            {errorCode === 'account_blocked'
              ? 'Этот аккаунт заблокирован.'
              : 'У текущего аккаунта нет разрешения на вход в этот раздел.'}
          </p>

          <div className="flex flex-col gap-2.5 sm:flex-row">
            <Button to="/" variant="primary" className="flex-1">
              На главную
            </Button>
            <Button type="button" variant="secondary" className="flex-1" disabled={busy} onClick={handleSwitchAccount}>
              Сменить аккаунт
            </Button>
          </div>
        </div>
      </div>
    )
  }

  // View A: TOTP 2FA verification / first-time enrollment
  if (isMfaStep) {
    const qrSrc = normalizeQrDataUri(enrollData?.totp?.qr_code)
    const manualSecret = enrollData?.totp?.secret || ''

    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas px-4 py-8 q-glow-ink">
        <div className="w-full max-w-md space-y-5 rounded-2xl border border-hairline-strong bg-surface-card p-7">
          <div className="flex items-center gap-3">
            <span className="flex size-11 items-center justify-center rounded-xl border border-safe/40 bg-safe-tint text-safe">
              <Icon name="shield" className="size-5" />
            </span>
            <div>
              <p className="font-mono text-xs uppercase tracking-[0.06em] text-mute">ШАГ 2 ИЗ 2 · 2FA (AAL2)</p>
              <h1 className="mt-1 font-display text-2xl font-normal text-ink">
                {enrollData ? 'Подключение Google Authenticator' : 'Подтверждение 2FA'}
              </h1>
            </div>
          </div>

          <p className="font-mono text-xs text-ash">{user?.email}</p>

          {localError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-lg border border-signal/60 bg-signal-tint px-3.5 py-2.5 text-sm text-ink"
            >
              <Icon name="warning" className="mt-0.5 size-4 shrink-0 text-signal" />
              <span>{localError}</span>
            </div>
          )}

          {mfaLoading ? (
            <div className="rounded-xl border border-hairline bg-surface-deep px-4 py-8 text-center font-mono text-xs uppercase tracking-[0.06em] text-mute">
              Подготовка 2FA…
            </div>
          ) : (
            <form onSubmit={handleVerifyTotp} className="space-y-4">
              {enrollData && (
                <div className="space-y-3 rounded-xl border border-hairline bg-surface-deep p-4">
                  <p className="text-xs leading-relaxed text-body">
                    Отсканируйте QR-код в приложении <span className="text-ink">Google Authenticator</span>, 1Password или Authy, затем введите 6-значный код ниже:
                  </p>
                  {qrSrc && (
                    <div className="mx-auto flex w-fit items-center justify-center rounded-xl bg-white p-3">
                      <img src={qrSrc} alt="QR-код для подключения 2FA" className="size-44" />
                    </div>
                  )}
                  {manualSecret && (
                    <div className="space-y-1">
                      <p className="font-mono text-[11px] uppercase tracking-[0.05em] text-mute">
                        Или введите ключ вручную
                      </p>
                      <div className="flex items-center gap-2">
                        <code className="flex-1 overflow-x-auto rounded-lg border border-hairline bg-canvas px-2.5 py-1.5 font-mono text-xs text-ink">
                          {manualSecret}
                        </code>
                        <button
                          type="button"
                          onClick={handleCopySecret}
                          className="shrink-0 rounded-lg border border-hairline-strong bg-surface-elevated px-2.5 py-1.5 font-mono text-[11px] text-charcoal hover:border-mute hover:text-ink"
                        >
                          {copiedSecret ? 'Скопировано' : 'Копировать'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div>
                <label
                  htmlFor="admin-totp-code"
                  className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.06em] text-mute"
                >
                  6-значный код из аутентификатора
                </label>
                <input
                  id="admin-totp-code"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  autoFocus
                  maxLength={6}
                  placeholder="000000"
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  className="w-full rounded-xl border border-hairline-strong bg-surface-deep px-4 py-3 text-center font-mono text-2xl tracking-[0.35em] text-ink outline-none transition-colors focus:border-ink"
                />
              </div>

              <Button
                type="submit"
                variant="primary"
                className="w-full"
                disabled={busy || totpCode.length !== 6 || (!verifiedFactorId && !enrollData?.id)}
              >
                {busy ? 'Проверка…' : enrollData ? 'Активировать 2FA и войти' : 'Подтвердить и войти'}
              </Button>
            </form>
          )}

          <div className="flex items-center justify-between border-t border-hairline pt-4 text-xs">
            <button
              type="button"
              onClick={handleSwitchAccount}
              disabled={busy}
              className="text-mute transition-colors hover:text-ink"
            >
              Выйти и сменить аккаунт
            </button>
            <Button to="/" variant="secondary" className="h-8 px-3 text-xs">
              На главную
            </Button>
          </div>
        </div>
      </div>
    )
  }

  // View B: Email + Password login form (+ optional Google OAuth button)
  const reasonText = LOGIN_REASON_MESSAGES[errorCode] || errorMessage || LOGIN_REASON_MESSAGES.missing_token

  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas px-4 py-8 q-glow-ink">
      <div className="w-full max-w-md space-y-6 rounded-2xl border border-hairline-strong bg-surface-card p-7">
        <div className="flex items-center gap-3">
          <span className="flex size-11 items-center justify-center rounded-xl border border-signal/50 bg-signal-tint text-signal">
            <Icon name="lock" className="size-5" />
          </span>
          <div>
            <p className="font-mono text-xs uppercase tracking-[0.06em] text-mute">QORGAU · ADMIN CONSOLE</p>
            <h1 className="mt-1 font-display text-2xl font-normal text-ink">Вход в админ-панель</h1>
          </div>
        </div>

        <p className="text-sm leading-relaxed text-body">{reasonText}</p>

        {localError && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-lg border border-signal/60 bg-signal-tint px-3.5 py-2.5 text-sm text-ink"
          >
            <Icon name="warning" className="mt-0.5 size-4 shrink-0 text-signal" />
            <span>{localError}</span>
          </div>
        )}

        <form onSubmit={handlePasswordSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="admin-login-email"
              className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.06em] text-mute"
            >
              Email администратора
            </label>
            <input
              id="admin-login-email"
              name="email"
              type="email"
              required
              autoComplete="username"
              placeholder="admin@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-xl border border-hairline-strong bg-surface-deep px-3.5 py-2.5 text-sm text-ink placeholder:text-stone outline-none transition-colors focus:border-ink"
            />
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label
                htmlFor="admin-login-password"
                className="font-mono text-[11px] uppercase tracking-[0.06em] text-mute"
              >
                Пароль
              </label>
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="font-mono text-[11px] text-ash hover:text-ink"
              >
                {showPassword ? 'Скрыть' : 'Показать'}
              </button>
            </div>
            <input
              id="admin-login-password"
              name="password"
              type={showPassword ? 'text' : 'password'}
              required
              autoComplete="current-password"
              placeholder="Введите пароль"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-xl border border-hairline-strong bg-surface-deep px-3.5 py-2.5 text-sm text-ink placeholder:text-stone outline-none transition-colors focus:border-ink"
            />
          </div>

          <Button type="submit" variant="primary" className="w-full" disabled={busy}>
            {busy ? 'Вход…' : 'Войти по паролю и 2FA'}
          </Button>
        </form>

        <div className="flex items-center gap-3">
          <div className="h-px flex-1 bg-hairline" />
          <span className="font-mono text-[11px] uppercase tracking-[0.06em] text-stone">или</span>
          <div className="h-px flex-1 bg-hairline" />
        </div>

        <div className="space-y-3">
          <Button type="button" variant="secondary" className="w-full" disabled={busy} onClick={handleGoogleLogin}>
            Войти через Google
          </Button>
          <Link
            to="/"
            className="flex items-center justify-center gap-1.5 py-1 text-xs text-mute transition-colors hover:text-ink"
          >
            <Icon name="arrowLeft" className="size-3.5" />
            На главную
          </Link>
        </div>
      </div>
    </div>
  )
}
