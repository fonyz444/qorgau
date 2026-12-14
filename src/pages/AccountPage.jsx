import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import AttemptHistoryPanel from '../components/AttemptHistoryPanel.jsx'
import Icon from '../components/Icon.jsx'
import ProgressPanel from '../components/ProgressPanel.jsx'
import VulnerabilityProfilePanel from '../components/VulnerabilityProfilePanel.jsx'
import Button from '../components/ui/Button.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import { useProgress } from '../context/ProgressContext.jsx'
import { apiFetch } from '../lib/api.js'

const LOCALE_OPTIONS = [
  { value: 'kk', labelKey: 'account.localeKk' },
  { value: 'ru', labelKey: 'account.localeRu' },
  { value: 'en', labelKey: 'account.localeEn' },
]

export default function AccountPage() {
  const { user, session, profile, updateProfile, signOut } = useAuth()
  const { locale: activeLocale, setLocale, t } = useLocale()
  const { totalScore, completedCount } = useProgress()
  const navigate = useNavigate()

  const [tab, setTab] = useState('progress') // 'progress' | 'history' | 'settings'
  const [draftName, setDraftName] = useState(null)
  const [draftLocale, setDraftLocale] = useState(null)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState('')

  const [reloadNonce, setReloadNonce] = useState(0)
  const [insightsState, setInsightsState] = useState({
    key: null,
    data: null,
    error: '',
  })

  const accessToken = session?.access_token ?? null
  const fetchKey = accessToken ? `${user?.id || ''}:${totalScore}:${completedCount}:${reloadNonce}` : null

  useEffect(() => {
    if (!accessToken || !fetchKey) return undefined
    let active = true
    const currentKey = fetchKey

    apiFetch('/api/attempts', { token: accessToken })
      .then((res) => {
        if (active) {
          setInsightsState({ key: currentKey, data: res, error: '' })
        }
      })
      .catch((err) => {
        if (active) {
          setInsightsState({
            key: currentKey,
            data: null,
            error: err?.message || 'Failed to load vulnerability profile',
          })
        }
      })

    return () => {
      active = false
    }
  }, [accessToken, fetchKey])

  const retryInsights = useCallback(() => {
    setReloadNonce((n) => n + 1)
  }, [])

  const insightsLoading = Boolean(fetchKey && insightsState.key !== fetchKey)
  const insightsData = insightsState.data
  const insightsError = insightsState.key === fetchKey ? insightsState.error : ''
  const historyCount = insightsData?.history?.length ?? 0

  const displayName = draftName ?? profile?.displayName ?? user?.email?.split('@')[0] ?? ''
  const locale = draftLocale ?? profile?.locale ?? activeLocale

  async function handleSave(e) {
    e.preventDefault()
    if (!displayName.trim()) return
    setSaving(true)
    setSaved(false)
    setError('')
    try {
      await updateProfile({ display_name: displayName.trim(), locale })
      setLocale(locale, { syncProfile: false })
      setDraftName(null)
      setDraftLocale(null)
      setSaved(true)
    } catch (err) {
      setError(err?.message || 'Failed to update profile')
    } finally {
      setSaving(false)
    }
  }

  async function handleSignOut() {
    await signOut()
    navigate('/', { replace: true })
  }

  return (
    <div className="space-y-8">
      {/* Compact profile header + 3-tab switch */}
      <div className="flex flex-col gap-5 border-b border-hairline-strong pb-6 lg:flex-row lg:items-end lg:justify-between">
        <div className="flex items-center gap-4">
          <span className="flex size-14 shrink-0 items-center justify-center rounded-2xl border border-hairline-strong bg-surface-card text-ink">
            <Icon name="user" className="size-7" />
          </span>
          <div className="min-w-0">
            <p className="font-mono text-xs uppercase tracking-[0.06em] text-mute">{t('account.eyebrow')}</p>
            <h1 className="mt-1 truncate font-display text-3xl font-normal leading-none tracking-[-0.01em] text-ink sm:text-4xl">
              {displayName || t('account.title')}
            </h1>
            <p className="mt-1.5 truncate font-mono text-xs text-ash">{user?.email || '—'}</p>
          </div>
        </div>

        <div
          role="tablist"
          aria-label={t('account.title')}
          className="inline-flex flex-wrap gap-1 self-start rounded-xl border border-hairline-strong bg-surface-card p-1 lg:self-auto"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'progress'}
            onClick={() => setTab('progress')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors ${
              tab === 'progress' ? 'bg-primary text-primary-on' : 'text-mute hover:text-ink'
            }`}
          >
            <Icon name="shield" className="size-4" />
            {t('account.tabProgress')}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'history'}
            onClick={() => setTab('history')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors ${
              tab === 'history' ? 'bg-primary text-primary-on' : 'text-mute hover:text-ink'
            }`}
          >
            <Icon name="fileText" className="size-4" />
            <span>{t('account.tabHistory')}</span>
            {historyCount > 0 && (
              <span
                className={`rounded-md px-1.5 py-0.5 font-mono text-[10px] ${
                  tab === 'history' ? 'bg-black/15 text-primary-on' : 'bg-surface-elevated text-mute'
                }`}
              >
                {historyCount}
              </span>
            )}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'settings'}
            onClick={() => setTab('settings')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors ${
              tab === 'settings' ? 'bg-primary text-primary-on' : 'text-mute hover:text-ink'
            }`}
          >
            <Icon name="settings" className="size-4" />
            {t('account.tabSettings')}
          </button>
        </div>
      </div>

      {tab === 'progress' && (
        <div className="space-y-10">
          <VulnerabilityProfilePanel
            profile={insightsData?.profile ?? null}
            scamChecksSummary={insightsData?.scamChecksSummary ?? null}
            loading={insightsLoading}
            error={insightsError}
            onRetry={retryInsights}
          />
          <div className="border-t border-hairline-strong pt-8">
            <ProgressPanel showHeader={false} />
          </div>
        </div>
      )}

      {tab === 'history' && (
        <AttemptHistoryPanel
          history={insightsData?.history ?? []}
          loading={insightsLoading}
          error={insightsError}
          onRetry={retryInsights}
        />
      )}

      {tab === 'settings' && (
        <form
          onSubmit={handleSave}
          className="max-w-xl space-y-6 rounded-xl border border-hairline-strong bg-surface-card p-6 sm:p-7"
        >
          {error && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-lg border border-signal/60 bg-signal-tint px-4 py-3 text-sm text-ink"
            >
              <Icon name="warning" className="mt-0.5 size-4 shrink-0 text-signal" />
              <span>{error}</span>
            </div>
          )}

          {saved && !error && (
            <div
              role="status"
              className="flex items-start gap-2.5 rounded-lg border border-safe/60 bg-safe-tint px-4 py-3 text-sm text-ink"
            >
              <Icon name="check" className="mt-0.5 size-4 shrink-0 text-safe" />
              <span>{t('account.savedNotice')}</span>
            </div>
          )}

          <div className="space-y-1.5">
            <span className="block font-mono text-xs uppercase tracking-[0.05em] text-mute">
              {t('account.emailLabel')}
            </span>
            <p className="rounded-lg border border-hairline bg-surface-deep px-3.5 py-2.5 font-mono text-sm text-charcoal">
              {user?.email || '—'}
            </p>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="account-name" className="block font-mono text-xs uppercase tracking-[0.05em] text-mute">
              {t('account.displayNameLabel')}
            </label>
            <input
              id="account-name"
              type="text"
              maxLength={40}
              required
              value={displayName}
              onChange={(e) => {
                setDraftName(e.target.value)
                setSaved(false)
              }}
              placeholder={t('account.displayNamePlaceholder')}
              className="h-12 w-full rounded-lg border border-hairline-strong bg-surface-deep px-3.5 text-base text-ink placeholder:text-stone focus:border-ink focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="account-locale" className="block font-mono text-xs uppercase tracking-[0.05em] text-mute">
              {t('account.localeLabel')}
            </label>
            <select
              id="account-locale"
              value={locale}
              onChange={(e) => {
                setDraftLocale(e.target.value)
                setSaved(false)
              }}
              className="h-12 w-full rounded-lg border border-hairline-strong bg-surface-deep px-3.5 text-base text-ink focus:border-ink focus:outline-none"
            >
              {LOCALE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {t(opt.labelKey)}
                </option>
              ))}
            </select>
            <p className="text-xs text-ash">{t('account.localeHint')}</p>
          </div>

          <div className="flex flex-col gap-3 border-t border-hairline pt-5 sm:flex-row sm:items-center sm:justify-between">
            <Button type="submit" disabled={saving || !displayName.trim()}>
              {saving ? t('account.saving') : t('account.saveButton')}
            </Button>
            <Button type="button" variant="danger" onClick={handleSignOut}>
              <Icon name="logout" className="size-4" />
              {t('account.signOut')}
            </Button>
          </div>
        </form>
      )}
    </div>
  )
}
