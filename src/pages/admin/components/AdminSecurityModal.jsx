import { useEffect, useState } from 'react'
import Icon from '../../../components/Icon.jsx'
import Badge from '../../../components/ui/Badge.jsx'
import Button from '../../../components/ui/Button.jsx'
import { useAuth } from '../../../context/AuthContext.jsx'
import { normalizeQrDataUri } from './AdminAuthGate.jsx'

const MIN_PASSWORD_LENGTH = 12

export default function AdminSecurityModal({
  open,
  mode = 'security',
  admin,
  onClose,
  onSessionUpdated,
  onGoogleReauth,
}) {
  const { updatePassword, listMfaFactors, enrollTotp, verifyTotp, unenrollMfaFactor } = useAuth()

  const [factorsLoading, setFactorsLoading] = useState(false)
  const [verifiedFactor, setVerifiedFactor] = useState(null)
  const [enrollData, setEnrollData] = useState(null)
  const [totpCode, setTotpCode] = useState('')
  const [copiedSecret, setCopiedSecret] = useState(false)

  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPasswords, setShowPasswords] = useState(false)

  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    if (!open) return undefined
    let active = true

    async function loadFactors() {
      setFactorsLoading(true)
      setError('')
      setNotice('')
      setEnrollData(null)
      setTotpCode('')
      try {
        const data = await listMfaFactors()
        if (!active) return
        const verified = (data?.totp ?? []).find((f) => f.status === 'verified') || null
        setVerifiedFactor(verified)
      } catch (err) {
        if (active) setError(err?.message || 'Не удалось загрузить статус 2FA.')
      } finally {
        if (active) setFactorsLoading(false)
      }
    }

    loadFactors()
    return () => {
      active = false
    }
  }, [open, listMfaFactors])

  if (!open) return null

  async function handleStartEnroll() {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const enrolled = await enrollTotp('QORGAU Admin')
      setEnrollData(enrolled)
      setTotpCode('')
    } catch (err) {
      setError(err?.message || 'Не удалось создать QR-код для 2FA.')
    } finally {
      setBusy(false)
    }
  }

  async function handleVerifyTotp(e) {
    e.preventDefault()
    const targetId = enrollData?.id || verifiedFactor?.id
    const clean = totpCode.replace(/\s+/g, '')
    if (!targetId || clean.length !== 6) return

    setBusy(true)
    setError('')
    setNotice('')
    try {
      await verifyTotp({ factorId: targetId, code: clean })
      const refreshed = await listMfaFactors()
      const verified = (refreshed?.totp ?? []).find((f) => f.status === 'verified') || null
      setVerifiedFactor(verified)
      setEnrollData(null)
      setTotpCode('')
      setNotice(
        mode === 'reauth'
          ? 'Подтверждение 2FA обновлено — опасные действия разблокированы на 5 минут.'
          : '2FA (Google Authenticator) подтверждена, сессия обновлена до AAL2.',
      )
      onSessionUpdated()
      if (mode === 'reauth') {
        onClose()
      }
    } catch (err) {
      setError(err?.message || 'Неверный 6-значный код.')
    } finally {
      setBusy(false)
    }
  }

  async function handleResetTotp() {
    if (!verifiedFactor?.id) return
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await unenrollMfaFactor(verifiedFactor.id)
      setVerifiedFactor(null)
      const enrolled = await enrollTotp('QORGAU Admin')
      setEnrollData(enrolled)
      setTotpCode('')
      setNotice('Старый ключ 2FA удалён. Отсканируйте новый QR-код и подтвердите его.')
    } catch (err) {
      setError(err?.message || 'Не удалось сбросить 2FA. Возможно, нужна свежая сессия AAL2.')
    } finally {
      setBusy(false)
    }
  }

  async function handleSavePassword(e) {
    e.preventDefault()
    if (newPassword.length < MIN_PASSWORD_LENGTH) {
      setError(`Минимальная длина пароля — ${MIN_PASSWORD_LENGTH} символов.`)
      return
    }
    if (newPassword !== confirmPassword) {
      setError('Пароли не совпадают.')
      return
    }

    setBusy(true)
    setError('')
    setNotice('')
    try {
      await updatePassword(newPassword)
      setNewPassword('')
      setConfirmPassword('')
      setNotice('Пароль сохранён. Теперь можно входить в /admin по email, паролю и коду 2FA без Google.')
    } catch (err) {
      setError(err?.message || 'Не удалось сохранить пароль.')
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

  const qrSrc = normalizeQrDataUri(enrollData?.totp?.qr_code)
  const manualSecret = enrollData?.totp?.secret || ''

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs" role="dialog" aria-modal="true">
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-hairline-strong bg-surface-card p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-hairline pb-4">
          <div className="flex items-center gap-3">
            <span className="flex size-10 items-center justify-center rounded-xl border border-safe/40 bg-safe-tint text-safe">
              <Icon name="key" className="size-5" />
            </span>
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.06em] text-mute">
                {mode === 'reauth' ? 'ПОДТВЕРЖДЕНИЕ ДЕЙСТВИЯ' : 'БЕЗОПАСНОСТЬ АККАУНТА'}
              </p>
              <h2 className="mt-0.5 font-display text-xl font-normal text-ink">
                {mode === 'reauth' ? 'Повторная проверка (Re-auth)' : 'Пароль и 2FA (Google Authenticator)'}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть окно"
            className="flex size-8 items-center justify-center rounded-lg border border-hairline-strong bg-surface-elevated text-mute hover:text-ink"
          >
            <Icon name="close" className="size-4" />
          </button>
        </div>

        <div className="mt-4 space-y-5">
          {error && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-lg border border-signal/60 bg-signal-tint px-3.5 py-2.5 text-sm text-ink"
            >
              <Icon name="warning" className="mt-0.5 size-4 shrink-0 text-signal" />
              <span>{error}</span>
            </div>
          )}

          {notice && (
            <div
              role="status"
              className="flex items-start gap-2.5 rounded-lg border border-safe/50 bg-safe-tint px-3.5 py-2.5 text-sm text-ink"
            >
              <Icon name="check" className="mt-0.5 size-4 shrink-0 text-safe" />
              <span>{notice}</span>
            </div>
          )}

          {/* 2FA / TOTP Section */}
          <section className="space-y-3 rounded-xl border border-hairline bg-surface-deep p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-medium text-ink">Двухфакторная аутентификация (TOTP)</h3>
                <p className="mt-0.5 text-xs text-mute">
                  Обязательна для входа по паролю и позволяет подтверждать опасные действия без Google.
                </p>
              </div>
              <Badge variant={verifiedFactor ? 'success' : 'warning'}>
                {factorsLoading ? 'Проверка…' : verifiedFactor ? '2FA включена' : 'Не подключена'}
              </Badge>
            </div>

            {!factorsLoading && verifiedFactor && !enrollData && (
              <form onSubmit={handleVerifyTotp} className="space-y-3 pt-1">
                <div>
                  <label
                    htmlFor="modal-reauth-totp"
                    className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.06em] text-mute"
                  >
                    Введите 6-значный код для обновления Re-auth (на 5 мин)
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="modal-reauth-totp"
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      autoFocus={mode === 'reauth'}
                      maxLength={6}
                      placeholder="000000"
                      value={totpCode}
                      onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      className="flex-1 rounded-xl border border-hairline-strong bg-canvas px-3.5 py-2 text-center font-mono text-lg tracking-[0.3em] text-ink outline-none focus:border-ink"
                    />
                    <Button type="submit" variant="primary" disabled={busy || totpCode.length !== 6}>
                      Подтвердить
                    </Button>
                  </div>
                </div>

                {mode !== 'reauth' && (
                  <div className="flex items-center justify-between border-t border-hairline pt-2.5 text-xs">
                    <span className="font-mono text-ash">
                      Ключ: {verifiedFactor.friendly_name || 'QORGAU Admin'} · AAL: {String(admin?.aal || 'aal1').toUpperCase()}
                    </span>
                    <button
                      type="button"
                      onClick={handleResetTotp}
                      disabled={busy}
                      className="text-mute transition-colors hover:text-[#ff9399]"
                    >
                      Перепривязать 2FA
                    </button>
                  </div>
                )}
              </form>
            )}

            {!factorsLoading && !verifiedFactor && !enrollData && (
              <div className="space-y-3 pt-1">
                <Button type="button" variant="primary" className="w-full" disabled={busy} onClick={handleStartEnroll}>
                  Подключить Google Authenticator (QR-код)
                </Button>
                {mode === 'reauth' && (
                  <Button type="button" variant="secondary" className="w-full" disabled={busy} onClick={onGoogleReauth}>
                    Подтвердить через Google сейчас
                  </Button>
                )}
              </div>
            )}

            {enrollData && (
              <form onSubmit={handleVerifyTotp} className="space-y-3 pt-1">
                <p className="text-xs leading-relaxed text-body">
                  Отсканируйте QR-код в <span className="text-ink">Google Authenticator</span>, 1Password или Authy, затем введите 6-значный код:
                </p>
                {qrSrc && (
                  <div className="mx-auto flex w-fit items-center justify-center rounded-xl bg-white p-3">
                    <img src={qrSrc} alt="QR-код для 2FA" className="size-44" />
                  </div>
                )}
                {manualSecret && (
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
                )}
                <div className="flex gap-2">
                  <input
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    placeholder="000000"
                    value={totpCode}
                    onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    className="flex-1 rounded-xl border border-hairline-strong bg-canvas px-3.5 py-2 text-center font-mono text-lg tracking-[0.3em] text-ink outline-none focus:border-ink"
                  />
                  <Button type="submit" variant="primary" disabled={busy || totpCode.length !== 6}>
                    Активировать
                  </Button>
                </div>
              </form>
            )}
          </section>

          {/* Password Setup / Change Section */}
          {mode !== 'reauth' && (
            <section className="space-y-3 rounded-xl border border-hairline bg-surface-deep p-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-medium text-ink">Пароль администратора</h3>
                  <p className="mt-0.5 text-xs text-mute">
                    Для входа на /admin по Email + Пароль + 2FA без использования Google.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowPasswords((v) => !v)}
                  className="font-mono text-[11px] text-ash hover:text-ink"
                >
                  {showPasswords ? 'Скрыть' : 'Показать'}
                </button>
              </div>

              <form onSubmit={handleSavePassword} className="space-y-3">
                <div>
                  <label
                    htmlFor="admin-new-password"
                    className="mb-1 block font-mono text-[11px] uppercase tracking-[0.06em] text-mute"
                  >
                    Новый пароль (минимум {MIN_PASSWORD_LENGTH} символов)
                  </label>
                  <input
                    id="admin-new-password"
                    type={showPasswords ? 'text' : 'password'}
                    autoComplete="new-password"
                    minLength={MIN_PASSWORD_LENGTH}
                    required
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Минимум 12 символов"
                    className="w-full rounded-xl border border-hairline-strong bg-canvas px-3.5 py-2 text-sm text-ink outline-none focus:border-ink"
                  />
                </div>
                <div>
                  <label
                    htmlFor="admin-confirm-password"
                    className="mb-1 block font-mono text-[11px] uppercase tracking-[0.06em] text-mute"
                  >
                    Повторите пароль
                  </label>
                  <input
                    id="admin-confirm-password"
                    type={showPasswords ? 'text' : 'password'}
                    autoComplete="new-password"
                    minLength={MIN_PASSWORD_LENGTH}
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Повторите пароль"
                    className="w-full rounded-xl border border-hairline-strong bg-canvas px-3.5 py-2 text-sm text-ink outline-none focus:border-ink"
                  />
                </div>
                <Button
                  type="submit"
                  variant="secondary"
                  className="w-full"
                  disabled={busy || newPassword.length < MIN_PASSWORD_LENGTH || !confirmPassword}
                >
                  {busy ? 'Сохранение…' : 'Сохранить пароль'}
                </Button>
              </form>
            </section>
          )}
        </div>
      </div>
    </div>
  )
}
