import { useCallback, useEffect, useState } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext.jsx'
import { adminApi } from '../../lib/adminApi.js'
import AdminContentPage from './AdminContentPage.jsx'
import AdminDashboardPage from './AdminDashboardPage.jsx'
import AdminLayout from './AdminLayout.jsx'
import AdminLogsPage from './AdminLogsPage.jsx'
import AdminRolesPage from './AdminRolesPage.jsx'
import AdminUsersPage from './AdminUsersPage.jsx'
import AdminAuthGate from './components/AdminAuthGate.jsx'
import AdminSecurityModal from './components/AdminSecurityModal.jsx'

export default function AdminApp() {
  const { session, user, loading: authLoading, reauthWithGoogle } = useAuth()
  const { pathname } = useLocation()
  const [refreshNonce, setRefreshNonce] = useState(0)
  const [verifiedState, setVerifiedState] = useState({
    sessionKey: null,
    admin: null,
    errorCode: '',
    errorMessage: '',
  })
  const [reauthPrompt, setReauthPrompt] = useState('')
  const [securityModalMode, setSecurityModalMode] = useState(null)

  const sessionKey = user ? `${user.id}:${session?.access_token || ''}:${refreshNonce}` : null

  const refreshAdminSession = useCallback(() => {
    setReauthPrompt('')
    setRefreshNonce((n) => n + 1)
  }, [])

  useEffect(() => {
    if (authLoading || !user || !sessionKey) return undefined
    let active = true
    const currentKey = sessionKey

    adminApi
      .me()
      .then((res) => {
        if (active) {
          setVerifiedState({ sessionKey: currentKey, admin: res.admin, errorCode: '', errorMessage: '' })
        }
      })
      .catch((err) => {
        if (active) {
          setVerifiedState({
            sessionKey: currentKey,
            admin: null,
            errorCode: err?.code || 'forbidden',
            errorMessage: err?.message || 'Доступ запрещён',
          })
        }
      })

    return () => {
      active = false
    }
  }, [authLoading, user, sessionKey])

  const hasMatchingCheck = Boolean(sessionKey && verifiedState.sessionKey === sessionKey)
  const admin = user && verifiedState.admin && verifiedState.admin.id === user.id ? verifiedState.admin : null
  const isChecking = Boolean(authLoading || (user && !hasMatchingCheck && !admin))
  const errorCode = !user ? 'missing_token' : hasMatchingCheck ? verifiedState.errorCode : ''
  const errorMessage = !user ? '' : hasMatchingCheck ? verifiedState.errorMessage : ''

  const handleGoogleReauth = useCallback(
    async (nextPath = pathname) => {
      try {
        await reauthWithGoogle(nextPath || '/admin')
      } catch (err) {
        setReauthPrompt(err?.message || 'Не удалось запустить повторный вход Google')
      }
    },
    [reauthWithGoogle, pathname],
  )

  const handleReauth = useCallback(
    async (nextPath = pathname) => {
      if (admin?.hasMfa || admin?.authMethod === 'password') {
        setSecurityModalMode('reauth')
        return
      }
      await handleGoogleReauth(nextPath)
    },
    [admin, handleGoogleReauth, pathname],
  )

  const handleApiError = useCallback((err) => {
    if (err?.code === 'reauth_required' || err?.code === 'admin_session_expired') {
      if (err.code === 'admin_session_expired') {
        setRefreshNonce((n) => n + 1)
      }
      setReauthPrompt(
        err.code === 'reauth_required'
          ? 'Опасное действие требует свежего подтверждения (в последние 5 минут) кодом 2FA или через Google.'
          : 'Админ-сессия истекла. Подтвердите вход заново.',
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
    return (
      <AdminAuthGate
        user={user}
        errorCode={errorCode}
        errorMessage={errorMessage}
        pathname={pathname}
        onSessionUpdated={refreshAdminSession}
      />
    )
  }

  const isAdmin = admin.role === 'super_admin' || admin.role === 'admin'

  return (
    <AdminLayout
      admin={admin}
      reauthPrompt={reauthPrompt}
      onDismissReauth={() => setReauthPrompt('')}
      onReauth={handleReauth}
      onOpenSecurity={() => setSecurityModalMode('security')}
    >
      <AdminSecurityModal
        open={Boolean(securityModalMode)}
        mode={securityModalMode || 'security'}
        admin={admin}
        onClose={() => setSecurityModalMode(null)}
        onSessionUpdated={refreshAdminSession}
        onGoogleReauth={() => handleGoogleReauth(pathname)}
      />
      <Routes>
        <Route index element={<AdminDashboardPage admin={admin} onApiError={handleApiError} />} />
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
