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

const ACTIVE_PILL =
  'bg-white/[0.14] font-medium text-ink shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]'
const INACTIVE_PILL = 'font-normal text-mute hover:bg-white/[0.06] hover:text-ink'

/**
 * Floating collapsible dark-mode side panel adapted to QORGAU.
 * Used both as the sticky desktop sidebar (expanded / icon-rail) and as the flush mobile drawer.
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
      className={`relative flex h-full flex-col transition-[width] duration-200 ease-out ${
        isMobileDrawer
          ? 'w-[288px] max-w-[84vw] rounded-r-[28px] border-r border-white/[0.18] bg-[#101014] shadow-[20px_0_60px_rgba(0,0,0,0.85),inset_-1px_0_0_rgba(255,255,255,0.06)]'
          : `rounded-[26px] border border-white/[0.12] bg-[#0c0c0f] shadow-[0_14px_40px_rgba(0,0,0,0.6),inset_0_1px_0_rgba(255,255,255,0.06)] ${
              isCompact ? 'w-[84px]' : 'w-[264px]'
            }`
      }`}
    >
      {/* Signature edge-anchored circular collapse/expand button — locked Y so nav never jumps */}
      {!isMobileDrawer && onToggleCollapse && (
        <button
          type="button"
          data-testid="sidebar-collapse-toggle"
          onClick={onToggleCollapse}
          aria-label={isCompact ? t('nav.expandSidebar') : t('nav.collapseSidebar')}
          title={isCompact ? t('nav.expandSidebar') : t('nav.collapseSidebar')}
          className="absolute top-[24px] -right-3.5 z-20 flex size-7 items-center justify-center rounded-full border border-white/[0.18] bg-[#1a1a20] text-ink shadow-[0_4px_12px_rgba(0,0,0,0.65)] transition-all duration-150 hover:border-white/35 hover:bg-[#262630]"
        >
          <Icon
            name="chevronLeft"
            className={`size-3.5 transition-transform duration-200 ${isCompact ? 'rotate-180' : ''}`}
          />
        </button>
      )}

      {/* Brand header — identical height in expanded & collapsed so nav Y stays locked */}
      <div
        className={`flex h-[76px] shrink-0 items-center ${
          isCompact ? 'justify-center px-3' : 'justify-between gap-2 px-4'
        }`}
      >
        <Link
          to="/"
          onClick={onNavigate}
          aria-label={t('app.wordmark')}
          title={t('app.wordmark')}
          className="inline-flex min-w-0 items-center gap-3 rounded-xl transition-opacity hover:opacity-85"
        >
          <span
            className={`flex shrink-0 items-center justify-center rounded-xl border border-white/[0.13] bg-white/[0.06] text-ink ${
              isCompact ? 'size-8' : 'size-9'
            }`}
          >
            <Icon name="shield" className={isCompact ? 'size-[17px]' : 'size-[19px]'} />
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
            className="flex size-8 shrink-0 items-center justify-center rounded-full border border-white/[0.14] bg-white/[0.07] text-charcoal transition-colors hover:border-white/25 hover:bg-white/[0.15] hover:text-ink"
          >
            <Icon name="close" className="size-4" />
          </button>
        )}
      </div>

      {/* Primary navigation */}
      <nav className="flex-1 overflow-y-auto px-3 pt-1 pb-2">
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
                  `group relative flex items-center rounded-xl text-[15px] transition-colors ${
                    isCompact
                      ? 'mx-auto size-11 justify-center'
                      : 'h-11 justify-between gap-3 px-3'
                  } ${isActive ? ACTIVE_PILL : INACTIVE_PILL}`
                }
              >
                {({ isActive }) => (
                  <>
                    <span className="flex min-w-0 items-center gap-3">
                      <Icon
                        name={item.icon}
                        className={`size-5 shrink-0 transition-colors ${
                          isActive ? 'text-ink' : 'text-mute group-hover:text-ink'
                        }`}
                      />
                      {!isCompact && <span className="truncate">{t(item.labelKey)}</span>}
                    </span>

                    {!isCompact && item.badgeKey && (
                      <span className="shrink-0 rounded-full bg-signal/24 px-2.5 py-0.5 text-[11px] font-semibold uppercase leading-tight tracking-[0.04em] text-[#ff9399]">
                        {t(item.badgeKey)}
                      </span>
                    )}

                    {isCompact && item.badgeKey && (
                      <span
                        aria-hidden="true"
                        className="absolute top-2 right-2 size-1.5 rounded-full bg-signal"
                      />
                    )}
                  </>
                )}
              </NavLink>
            </li>
          ))}
        </ul>

        {/* Clear section divider */}
        <div
          className={`my-4 h-px bg-white/[0.13] ${isCompact ? 'mx-auto w-9' : 'mx-3'}`}
          aria-hidden="true"
        />

        {/* Utility navigation: Profile (+ Progress inside) & Auth */}
        <ul className="space-y-1.5">
          <li>
            <NavLink
              to={profilePath}
              onClick={onNavigate}
              title={isCompact ? (user ? accountName : t('nav.account')) : undefined}
              aria-label={isCompact ? (user ? accountName : t('nav.account')) : undefined}
              className={({ isActive }) =>
                `group relative flex items-center rounded-xl text-[15px] transition-colors ${
                  isCompact
                    ? 'mx-auto size-11 justify-center'
                    : 'h-11 justify-between gap-3 px-3'
                } ${isActive ? ACTIVE_PILL : INACTIVE_PILL}`
              }
            >
              {({ isActive }) => (
                <>
                  <span className="flex min-w-0 items-center gap-3">
                    <Icon
                      name="user"
                      className={`size-5 shrink-0 transition-colors ${
                        isActive ? 'text-ink' : 'text-mute group-hover:text-ink'
                      }`}
                    />
                    {!isCompact && <span className="truncate">{user ? accountName : t('nav.account')}</span>}
                  </span>

                  {!isCompact && (
                    <span
                      className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold tabular-nums leading-tight ${
                        totalScore > 0
                          ? isActive
                            ? 'bg-safe/28 text-[#96f2c3] ring-1 ring-inset ring-safe/35'
                            : 'bg-safe/20 text-[#7ee0af]'
                          : 'bg-white/[0.08] text-mute'
                      }`}
                    >
                      {totalScore}/{maxTotalScore}
                    </span>
                  )}

                  {isCompact && totalScore > 0 && (
                    <span
                      aria-hidden="true"
                      className="absolute top-2 right-2 size-1.5 rounded-full bg-safe"
                    />
                  )}
                </>
              )}
            </NavLink>
          </li>

          {isAuthConfigured && !loading && user && profile?.isStaff && (
            <li>
              <NavLink
                to="/admin"
                onClick={onNavigate}
                title={isCompact ? t('nav.admin') : undefined}
                aria-label={isCompact ? t('nav.admin') : undefined}
                className={({ isActive }) =>
                  `group flex items-center rounded-xl text-[15px] transition-colors ${
                    isCompact ? 'mx-auto size-11 justify-center' : 'h-11 gap-3 px-3'
                  } ${isActive ? ACTIVE_PILL : INACTIVE_PILL}`
                }
              >
                <Icon name="shield" className="size-5 shrink-0" />
                {!isCompact && <span className="truncate">{t('nav.admin')}</span>}
              </NavLink>
            </li>
          )}

          {isAuthConfigured && !loading && user && (
            <li>
              <button
                type="button"
                onClick={handleSignOut}
                title={isCompact ? t('account.signOut') : undefined}
                aria-label={isCompact ? t('account.signOut') : undefined}
                className={`group flex items-center rounded-xl text-[15px] font-normal text-mute transition-colors hover:bg-signal/15 hover:text-[#ff9399] ${
                  isCompact ? 'mx-auto size-11 justify-center' : 'h-11 w-full gap-3 px-3'
                }`}
              >
                <Icon name="logout" className="size-5 shrink-0" />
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
                  `group flex items-center rounded-xl text-[15px] transition-colors ${
                    isCompact ? 'mx-auto size-11 justify-center' : 'h-11 gap-3 px-3'
                  } ${isActive ? ACTIVE_PILL : INACTIVE_PILL}`
                }
              >
                {({ isActive }) => (
                  <>
                    <Icon
                      name="lock"
                      className={`size-5 shrink-0 transition-colors ${
                        isActive ? 'text-ink' : 'text-mute group-hover:text-ink'
                      }`}
                    />
                    {!isCompact && <span className="truncate">{t('nav.signIn')}</span>}
                  </>
                )}
              </NavLink>
            </li>
          )}
        </ul>
      </nav>

      {/* Bottom pinned language switcher (KK · RU · EN) with safe-area mobile clearance */}
      <div
        className={`mt-auto px-3.5 pt-3 ${
          isMobileDrawer ? 'pb-[max(1.75rem,env(safe-area-inset-bottom))]' : 'pb-4'
        }`}
      >
        {isCompact ? (
          <button
            type="button"
            onClick={handleCycleLocale}
            aria-label={`${t('nav.languageLabel')}: ${locale.toUpperCase()}`}
            title={`${t('nav.languageLabel')}: ${locale.toUpperCase()}`}
            className="mx-auto flex h-12 w-12 flex-col items-center justify-center gap-0.5 rounded-xl border border-white/[0.12] bg-[#16161b] text-ink transition-colors hover:border-white/25 hover:bg-[#222228]"
          >
            <Icon name="globe" className="size-3.5 text-mute" />
            <span className="text-[10px] font-semibold uppercase leading-none tracking-[0.05em]">
              {locale}
            </span>
          </button>
        ) : (
          <div
            role="group"
            aria-label={t('nav.languageLabel')}
            className="grid grid-cols-3 gap-1 rounded-2xl border border-white/[0.09] bg-[#060608] p-1"
          >
            {supportedLocales.map((code) => {
              const active = locale === code
              return (
                <button
                  key={code}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setLocale(code)}
                  className={`h-8 rounded-xl text-xs uppercase tracking-[0.04em] transition-colors ${
                    active
                      ? 'bg-[#24242b] font-semibold text-ink shadow-[inset_0_1px_0_rgba(255,255,255,0.10)] ring-1 ring-inset ring-white/[0.14]'
                      : 'font-medium text-ash hover:text-ink'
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
