import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Icon from '../components/Icon.jsx'
import Button from '../components/ui/Button.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { useLocale } from '../context/LocaleContext.jsx'

const LOCALE_OPTIONS = [
  { value: 'kk', labelKey: 'account.localeKk' },
  { value: 'ru', labelKey: 'account.localeRu' },
  { value: 'en', labelKey: 'account.localeEn' },
]

export default function AccountPage() {
  const { user, profile, updateProfile, signOut } = useAuth()
  const { locale: activeLocale, setLocale, t } = useLocale()
  const navigate = useNavigate()

  const [draftName, setDraftName] = useState(null)
  const [draftLocale, setDraftLocale] = useState(null)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState('')

  const displayName = draftName ?? profile?.displayName ?? ''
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
    <div className="mx-auto max-w-xl space-y-8">
      <div>
        <p className="font-mono text-xs uppercase tracking-[0.06em] text-mute">{t('account.eyebrow')}</p>
        <h1 className="mt-2 font-display text-4xl font-normal leading-none tracking-[-0.01em] text-ink sm:text-5xl">
          {t('account.title')}
        </h1>
      </div>

      <form
        onSubmit={handleSave}
        className="space-y-6 rounded-xl border border-hairline-strong bg-surface-card p-6 sm:p-7"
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
    </div>
  )
}
