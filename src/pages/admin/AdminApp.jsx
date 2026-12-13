import { useCallback, useEffect, useState } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import Icon from '../../components/Icon.jsx'
import Button from '../../components/ui/Button.jsx'
import { useAuth } from '../../context/AuthContext.jsx'
import { adminApi } from '../../lib/adminApi.js'
import AdminContentPage from './AdminContentPage.jsx'
import AdminLayout from './AdminLayout.jsx'
import AdminLogsPage from './AdminLogsPage.jsx'
import AdminRolesPage from './AdminRolesPage.jsx'
import AdminUsersPage from './AdminUsersPage.jsx'

const ERROR_EXPLANATIONS = {
  missing_token: 'Для доступа к админ-панели требуется вход через Google.',
  invalid_token: 'Токен сессии недействителен или истёк. Войдите заново через Google.',
  session_revoked: 'Ваша сессия была отозвана. Выполните повторный вход через Google.',
  admin_session_expired: 'Короткая админ-сессия истекла (TTL 30–60 мин). Подтвердите вход через Google.',
  google_oauth_required:
    'Вход в админ-панель разрешён только напрямую через Google OAuth (вход по email-коду отклоняется).',
  mfa_required: 'Для доступа к админ-панели требуется двухфакторная аутентификация (AAL2).',
  admin_access_denied: 'Ваш email не включён в серверный список ADMIN_EMAILS.',
  admin_role_required: 'Вашему аккаунту не назначена активная роль в таблице admin_roles.',
  account_blocked: 'Ваш аккаунт заблокирован.',
}

function DashboardPlaceholder({ admin }) {
  const [status, setStatus] = useState({ loading: true, data: null, error: '' })

  useEffect(() => {
    let active = true
    adminApi
      .getStatsOverview({ period: '30d', locale: 'all', simulationId: 'all' })
      .then((res) => {
        if (active) setStatus({ loading: false, data: res, error: '' })
      })
      .catch((err) => {
        if (active) setStatus({ loading: false, data: null, error: err?.message || 'Ошибка загрузки' })
      })
    return () => {
      active = false
    }
  }, [])

  return (
    <div className="space-y-6">
      <div>
        <p className="font-mono text-xs uppercase tracking-[0.06em] text-mute">АНАЛИТИКА · ТОЛЬКО АГРЕГАТЫ (K ≥ 5)</p>
        <h1 className="mt-2 font-display text-4xl font-normal leading-none text-ink">Дашборд QORGAU</h1>
        <p className="mt-2 max-w-2xl text-sm text-charcoal">
          SQL-агрегаты (без PII и сырых сообщений) подключены. Графики Recharts и экспорт CSV/PNG будут добавлены на Шаге 7.
        </p>
      </div>

      <div className="rounded-xl border border-hairline-strong bg-surface-card p-6 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-mono text-xs uppercase tracking-[0.05em] text-mute">
            API /api/admin/stats/overview · роль: {admin.role}
          </span>
          {status.data && (
            <span className="rounded-full bg-safe/20 px-2.5 py-0.5 font-mono text-[11px] text-[#7ee0af]">
              {status.data.cached ? 'CACHE HIT' : 'LIVE RPC'} · k ≥ {status.data.minK}
            </span>
          )}
        </div>
        {status.loading && <p className="text-sm text-mute">Проверка подключения к аналитическим RPC…</p>}
        {status.error && <p className="text-sm text-signal">{status.error}</p>}
        {status.data && (
          <p className="text-sm text-charcoal">
            Эндпоинт активен, просмотр записан в <code className="font-mono text-xs text-ink">admin_audit_log</code>.
            Выборка за 30д:{' '}
            {status.data.data?.funnel?.suppressed
              ? 'недостаточно данных (n < 5)'
              : `n = ${status.data.data?.funnel?.sampleSize}`}
            .
          </p>
        )}
      </div>
    </div>
  )
}

export default function AdminApp() {
  const { user, loading: authLoading, reauthWithGoogle, signInWithGoogle } = useAuth()
  const { pathname } = useLocation()
  const [verifiedState, setVerifiedState] = useState({ userId: null, admin: null, errorCode: '', errorMessage: '' })
  const [reauthPrompt, setReauthPrompt] = useState('')

  useEffect(() => {
    if (authLoading || !user) return undefined
    let active = true
    const currentUserId = user.id

    adminApi
      .me()
      .then((res) => {
        if (active) {
          setVerifiedState({ userId: currentUserId, admin: res.admin, errorCode: '', errorMessage: '' })
        }
      })
      .catch((err) => {
        if (active) {
          setVerifiedState({
            userId: currentUserId,
            admin: null,
            errorCode: err?.code || 'forbidden',
            errorMessage: err?.message || 'Доступ запрещён',
          })
        }
      })

    return () => {
      active = false
    }
  }, [authLoading, user])

  const isChecking = Boolean(authLoading || (user && verifiedState.userId !== user.id))
  const admin = user && verifiedState.userId === user.id ? verifiedState.admin : null
  const errorCode = !user ? 'missing_token' : verifiedState.userId === user.id ? verifiedState.errorCode : ''
  const errorMessage = !user ? '' : verifiedState.userId === user.id ? verifiedState.errorMessage : ''

  const handleReauth = useCallback(
    async (nextPath = pathname) => {
      try {
        await reauthWithGoogle(nextPath || '/admin')
      } catch (err) {
        setReauthPrompt(err?.message || 'Не удалось запустить повторный вход Google')
      }
    },
    [reauthWithGoogle, pathname],
  )

  const handleApiError = useCallback((err) => {
    if (err?.code === 'reauth_required' || err?.code === 'admin_session_expired') {
      setReauthPrompt(
        err.code === 'reauth_required'
          ? 'Опасное действие требует свежего подтверждения входа через Google (в последние 5 минут).'
          : 'Админ-сессия истекла. Подтвердите вход через Google.',
      )
      return true
    }
    return false
  }, [])

  if (isChecking) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas px-4">
        <div className="rounded-xl border border-hairline-strong bg-surface-card px-6 py-5 text-center">
          <p className="font-mono text-xs uppercase tracking-[0.06em] text-mute">Проверка прав администратора…</p>
        </div>
      </div>
    )
  }

  if (!admin) {
    const canOfferGoogle =
      !user ||
      ['missing_token', 'invalid_token', 'session_revoked', 'admin_session_expired', 'google_oauth_required'].includes(
        errorCode,
      )
    const explanation = ERROR_EXPLANATIONS[errorCode] || errorMessage || 'Доступ к админ-панели закрыт.'

    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas px-4 q-glow-signal">
        <div className="w-full max-w-md space-y-6 rounded-2xl border border-hairline-strong bg-surface-card p-7">
          <div className="flex items-center gap-3">
            <span className="flex size-11 items-center justify-center rounded-xl border border-signal/50 bg-signal-tint text-signal">
              <Icon name="lock" className="size-5" />
            </span>
            <div>
              <p className="font-mono text-xs uppercase tracking-[0.06em] text-mute">QORGAU · ДОСТУП ОГРАНИЧЕН</p>
              <h1 className="mt-1 font-display text-2xl font-normal text-ink">Админ-панель</h1>
            </div>
          </div>

          <p className="text-sm leading-relaxed text-body">{explanation}</p>

          {errorCode && (
            <p className="rounded-lg border border-hairline bg-surface-deep px-3 py-2 font-mono text-xs text-ash">
              code: {errorCode}
            </p>
          )}

          <div className="flex flex-col gap-2.5 sm:flex-row">
            {canOfferGoogle && (
              <Button
                type="button"
                variant="primary"
                className="flex-1"
                onClick={() => signInWithGoogle({ nextPath: pathname || '/admin', forceLogin: true })}
              >
                Войти через Google
              </Button>
            )}
            <Button to="/" variant="secondary" className="flex-1">
              На главную
            </Button>
          </div>
        </div>
      </div>
    )
  }

  const isAdmin = admin.role === 'super_admin' || admin.role === 'admin'

  return (
    <AdminLayout
      admin={admin}
      reauthPrompt={reauthPrompt}
      onDismissReauth={() => setReauthPrompt('')}
      onReauth={handleReauth}
    >
      <Routes>
        <Route index element={<DashboardPlaceholder admin={admin} />} />
        <Route
          path="users"
          element={
            isAdmin ? (
              <AdminUsersPage admin={admin} onApiError={handleApiError} />
            ) : (
              <Navigate to="/admin" replace />
            )
          }
        />
        <Route
          path="content"
          element={<AdminContentPage admin={admin} onApiError={handleApiError} />}
        />
        <Route
          path="logs"
          element={
            isAdmin ? (
              <AdminLogsPage admin={admin} onApiError={handleApiError} />
            ) : (
              <Navigate to="/admin" replace />
            )
          }
        />
        <Route
          path="roles"
          element={
            admin.role === 'super_admin' ? (
              <AdminRolesPage admin={admin} onApiError={handleApiError} />
            ) : (
              <Navigate to="/admin" replace />
            )
          }
        />
        <Route path="*" element={<Navigate to="/admin" replace />} />
      </Routes>
    </AdminLayout>
  )
}
