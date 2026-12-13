import { useEffect } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import Button from '../components/ui/Button.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import { sanitizePostAuthRedirect } from '../lib/authRedirect.js'

export default function AuthCallbackPage() {
  const { user, loading } = useAuth()
  const { t } = useLocale()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()

  const urlError = searchParams.get('error_description') || searchParams.get('error') || ''
  const errorMessage = urlError || (!loading && !user ? t('auth.callbackError') : '')

  useEffect(() => {
    if (!urlError && !loading && user) {
      let target = '/account'
      try {
        const stored = window.sessionStorage.getItem('qorgau.auth.next')
        window.sessionStorage.removeItem('qorgau.auth.next')
        target = sanitizePostAuthRedirect(stored)
      } catch {
        // ignore storage errors
      }
      navigate(target, { replace: true })
    }
  }, [urlError, loading, user, navigate])

  if (errorMessage) {
    return (
      <div className="mx-auto max-w-md rounded-xl border border-signal/60 bg-surface-card p-6 text-center space-y-4">
        <p className="text-base text-ink">{errorMessage}</p>
        <Button to="/login" variant="secondary">
          {t('auth.backToLogin')}
        </Button>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-md rounded-xl border border-hairline-strong bg-surface-card p-8 text-center">
      <p className="font-mono text-xs uppercase tracking-[0.05em] text-mute">{t('auth.callbackTitle')}</p>
    </div>
  )
}
