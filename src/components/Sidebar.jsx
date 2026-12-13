import { Link, NavLink, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import { useProgress } from '../context/ProgressContext.jsx'
import Icon from './Icon.jsx'

const PRIMARY_ITEMS = [
  { to: '/', labelKey: 'nav.home', icon: 'home', end: true },
  { to: '/simulations', labelKey: 'nav.simulations', icon: 'grid', end: false },
  { to: '/ai-call', labelKey: 'nav.aiCall', icon: 'phone', end: true, badgeKey: 'nav.aiBadge' },
  { to: '/check', labelKey: 'nav.check', icon: 'search', end: true },
]

/**
 * Floating collapsible dark-mode side panel adapted to QORGAU.
 * Used both as the sticky desktop sidebar (expanded / icon-rail) and inside the mobile drawer.
 */
export default function Sidebar({ collapsed = false, onToggleCollapse, onNavigate, isMobileDrawer = false }) {
  const { user, profile, loading, isAuthConfigured, signOut } = useAuth()
  const { locale, setLocale, supportedLocales, t } = useLocale()
  const { totalScore, maxTotalScore } = useProgress()
  const navigate = useNavigate()

  const isCompact = !isMobileDrawer && collapsed
  const accountName = profile?.displayName || user?.email?.split('@')[0] || t('nav.account')
  const profilePath = user ? '/account' : '/progress'

  function handleCycleLocale() {
    const idx = supportedLocales.indexOf(locale)
    const next = supportedLocales[(idx + 1) % supportedLocales.length]
    setLocale(next)
  }

  async function handleSignOut() {
    await signOut()
    onNavigate?.()
    navigate('/', { replace: true })
  }

  return (
    <aside
      aria-label={t('nav.label')}
      className={`relative flex h-full flex-col rounded-[26px] border border-hairline-strong bg-surface-card shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] transition-[width] duration-200 ease-out ${
        isMobileDrawer ? 'w-[272px]' : isCompact ? 'w-[80px]' : 'w-[264px]'
      }`}
    >
      {/* Floating collapse/expand chevron button on right edge (desktop only) */}
      {!isMobileDrawer && onToggleCollapse && (
        <button
          type="button"
          data-testid="sidebar-collapse-toggle"
          onClick={onToggleCollapse}
          aria-label={isCompact ? t('nav.expandSidebar') : t('nav.collapseSidebar')}
          title={isCompact ? t('nav.expandSidebar') : t('nav.collapseSidebar')}
          className="absolute top-7 -right-3.5 z-20 flex size-7 items-center justify-center rounded-full border border-hairline-strong bg-surface-elevated text-ink shadow-sm transition-all duration-150 hover:border-mute hover:bg-primary hover:text-primary-on"
        >
          <Icon
            name="chevronLeft"
            className={`size-4 transition-transform duration-200 ${isCompact ? 'rotate-180' : ''}`}
          />
        </button>
      )}

      {/* Brand lockup (shield emblem + QORGAU wordmark, no city tag) */}
      <div
        className={`flex items-center ${
          isCompact ? 'justify-center px-3 pt-6 pb-5' : 'justify-between px-5 pt-6 pb-5'
        }`}
      >
        <Link
          to="/"
          onClick={onNavigate}
          aria-label={t('app.wordmark')}
          title={t('app.wordmark')}
          className="inline-flex min-w-0 items-center gap-3 rounded-xl transition-opacity hover:opacity-85"
        >
          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-hairline-strong bg-surface-elevated text-ink">
            <Icon name="shield" className="size-5" />
          </span>
          {!isCompact && (
            <span className="truncate font-display text-[22px] font-normal uppercase leading-none tracking-[0.06em] text-ink">
              {t('app.wordmark')}
            </span>
          )}
        </Link>

        {isMobileDrawer && onNavigate && (
          <button
            type="button"
            onClick={onNavigate}
            aria-label={t('nav.closeMenu')}
            className="flex size-8 items-center justify-center rounded-lg border border-hairline-strong bg-surface-elevated text-mute transition-colors hover:border-mute hover:text-ink"
          >
            <Icon name="close" className="size-4" />
          </button>
        )}
      </div>

      {/* Primary navigation */}
      <nav className="flex-1 overflow-y-auto px-3 py-1">
        <ul className="space-y-1.5">
          {PRIMARY_ITEMS.map((item) => (
            <li key={item.to}>
              <NavLink
                to={item.to}
                end={item.end}
                onClick={onNavigate}
                title={isCompact ? t(item.labelKey) : undefined}
                aria-label={isCompact ? t(item.labelKey) : undefined}
                className={({ isActive }) =>
                  `group flex h-11 items-center rounded-xl text-[15px] transition-colors ${
                    isCompact ? 'justify-center px-0' : 'justify-between gap-3 px-3.5'
                  } ${
                    isActive
                      ? 'bg-ink-tint font-medium text-ink ring-1 ring-inset ring-hairline-strong'
                      : 'text-mute hover:bg-surface-elevated hover:text-ink'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <span className="flex min-w-0 items-center gap-3">
                      <Icon
                        name={item.icon}
                        className={`size-[19px] shrink-0 transition-colors ${
                          isActive ? 'text-ink' : 'text-mute group-hover:text-ink'
                        }`}
                      />
                      {!isCompact && <span className="truncate">{t(item.labelKey)}</span>}
                    </span>
                    {!isCompact && item.badgeKey && (
                      <span className="shrink-0 rounded-full border border-signal/45 bg-signal-tint px-2 py-0.5 font-mono text-[10px] font-medium uppercase tracking-[0.05em] text-signal">
                        {t(item.badgeKey)}
                      </span>
                    )}
                  </>
                )}
              </NavLink>
            </li>
          ))}
        </ul>

        {/* Subtle divider matching reference */}
        <div className="my-5 mx-2 h-px bg-hairline-strong/80" aria-hidden="true" />

        {/* Utility / Profile + Progress + Auth */}
        <ul className="space-y-1.5">
          <li>
            <NavLink
              to={profilePath}
              onClick={onNavigate}
              title={isCompact ? (user ? accountName : t('nav.account')) : undefined}
              aria-label={isCompact ? (user ? accountName : t('nav.account')) : undefined}
              className={({ isActive }) =>
                `group flex h-11 items-center rounded-xl text-[15px] transition-colors ${
                  isCompact ? 'justify-center px-0' : 'justify-between gap-3 px-3.5'
                } ${
                  isActive
                    ? 'bg-ink-tint font-medium text-ink ring-1 ring-inset ring-hairline-strong'
                    : 'text-mute hover:bg-surface-elevated hover:text-ink'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <span className="flex min-w-0 items-center gap-3">
                    <Icon
                      name="user"
                      className={`size-[19px] shrink-0 transition-colors ${
                        isActive ? 'text-ink' : 'text-mute group-hover:text-ink'
                      }`}
                    />
                    {!isCompact && <span className="truncate">{user ? accountName : t('nav.account')}</span>}
                  </span>
                  {!isCompact && (
                    <span
                      className={`shrink-0 rounded-full border px-2 py-0.5 font-mono text-[11px] leading-none ${
                        totalScore > 0
                          ? 'border-safe/45 bg-safe-tint text-safe'
                          : 'border-hairline-strong bg-surface-elevated text-mute'
                      }`}
                    >
                      {totalScore}/{maxTotalScore}
                    </span>
                  )}
                </>
              )}
            </NavLink>
          </li>

          {isAuthConfigured && !loading && user && (
            <li>
              <button
                type="button"
                onClick={handleSignOut}
                title={isCompact ? t('account.signOut') : undefined}
                aria-label={isCompact ? t('account.signOut') : undefined}
                className={`group flex h-11 w-full items-center rounded-xl text-[15px] text-mute transition-colors hover:bg-signal-tint/60 hover:text-signal ${
                  isCompact ? 'justify-center px-0' : 'gap-3 px-3.5'
                }`}
              >
                <Icon name="logout" className="size-[19px] shrink-0" />
                {!isCompact && <span className="truncate">{t('account.signOut')}</span>}
              </button>
            </li>
          )}

          {isAuthConfigured && !loading && !user && (
            <li>
              <NavLink
                to="/login"
                onClick={onNavigate}
                title={isCompact ? t('nav.signIn') : undefined}
                aria-label={isCompact ? t('nav.signIn') : undefined}
                className={({ isActive }) =>
                  `group flex h-11 items-center rounded-xl text-[15px] transition-colors ${
                    isCompact ? 'justify-center px-0' : 'gap-3 px-3.5'
                  } ${
                    isActive
                      ? 'bg-primary font-medium text-primary-on'
                      : 'text-ink hover:bg-surface-elevated'
                  }`
                }
              >
                <Icon name="lock" className="size-[19px] shrink-0" />
                {!isCompact && <span className="truncate">{t('nav.signIn')}</span>}
              </NavLink>
            </li>
          )}
        </ul>
      </nav>

      {/* Bottom pinned language switcher (KK · RU · EN) — replaces bottom promo card */}
      <div className="mt-auto border-t border-hairline px-3 py-4">
        {isCompact ? (
          <button
            type="button"
            onClick={handleCycleLocale}
            aria-label={`${t('nav.languageLabel')}: ${locale.toUpperCase()}`}
            title={`${t('nav.languageLabel')}: ${locale.toUpperCase()}`}
            className="mx-auto flex h-10 w-12 items-center justify-center rounded-xl border border-hairline-strong bg-surface-deep font-mono text-xs font-medium uppercase tracking-[0.04em] text-ink transition-colors hover:border-mute hover:bg-surface-elevated"
          >
            {locale}
          </button>
        ) : (
          <div
            role="group"
            aria-label={t('nav.languageLabel')}
            className="grid grid-cols-3 gap-1 rounded-xl border border-hairline-strong bg-surface-deep p-1"
          >
            {supportedLocales.map((code) => {
              const active = locale === code
              return (
                <button
                  key={code}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setLocale(code)}
                  className={`h-8 rounded-lg font-mono text-xs uppercase tracking-[0.05em] transition-colors ${
                    active
                      ? 'bg-primary font-medium text-primary-on'
                      : 'text-mute hover:bg-surface-elevated hover:text-ink'
                  }`}
                >
                  {code}
                </button>
              )
            })}
          </div>
        )}
      </div>
    </aside>
  )
}
