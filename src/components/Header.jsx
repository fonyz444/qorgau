import { Link, NavLink } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import Icon from './Icon.jsx'

const links = [
  { to: '/', label: 'nav.home', end: true },
  { to: '/simulations', label: 'nav.simulations', end: false },
  { to: '/ai-call', label: 'nav.aiCall', end: true },
  { to: '/check', label: 'nav.check', end: true },
  { to: '/progress', label: 'nav.progress', end: true },
]

export default function Header() {
  const { user, profile, loading, isAuthConfigured } = useAuth()
  const { locale, setLocale, supportedLocales, t } = useLocale()
  const accountLabel = profile?.displayName || user?.email?.split('@')[0] || t('nav.account')

  return (
    <header className="border-b border-hairline-strong bg-canvas/90 backdrop-blur-sm">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-x-4 gap-y-3 px-4 py-4 sm:px-6">
        <Link
          to="/"
          className="inline-flex items-baseline gap-3 rounded-md py-0.5 font-display text-2xl font-normal uppercase tracking-[0.04em] text-ink transition-opacity hover:opacity-85"
        >
          <span>{t('app.wordmark')}</span>
          <span className="hidden font-mono text-xs uppercase tracking-[0.06em] text-mute sm:inline">
            {t('app.cityTag')}
          </span>
        </Link>

        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <nav aria-label={t('nav.label')}>
            <ul className="flex flex-wrap items-center gap-1">
              {links.map((link) => (
                <li key={link.to}>
                  <NavLink
                    to={link.to}
                    end={link.end}
                    className={({ isActive }) =>
                      `block rounded-lg px-3 py-2 text-sm font-medium transition-colors sm:px-3.5 sm:text-base ${
                        isActive
                          ? 'bg-surface-elevated text-ink ring-1 ring-inset ring-hairline-strong'
                          : 'text-mute hover:bg-surface-card hover:text-ink'
                      }`
                    }
                  >
                    {t(link.label)}
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>

          {/* Language switcher: KK · RU · EN */}
          <div
            role="group"
            aria-label={t('nav.languageLabel')}
            className="inline-flex items-center rounded-lg border border-hairline-strong bg-surface-card p-0.5"
          >
            {supportedLocales.map((code) => {
              const active = locale === code
              return (
                <button
                  key={code}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setLocale(code)}
                  className={`rounded-md px-2 py-1 font-mono text-xs uppercase tracking-[0.04em] transition-colors ${
                    active
                      ? 'bg-primary font-medium text-primary-on'
                      : 'text-mute hover:text-ink'
                  }`}
                >
                  {code}
                </button>
              )
            })}
          </div>

          {isAuthConfigured && !loading && (
            <div>
              {user ? (
                <NavLink
                  to="/account"
                  className={({ isActive }) =>
                    `inline-flex max-w-36 items-center gap-2 rounded-lg border px-3 py-1.5 text-sm font-medium transition-colors ${
                      isActive
                        ? 'border-ink bg-surface-elevated text-ink'
                        : 'border-hairline-strong bg-surface-card text-ink hover:border-mute hover:bg-surface-elevated'
                    }`
                  }
                >
                  <Icon name="user" className="size-4 shrink-0 text-mute" />
                  <span className="truncate">{accountLabel}</span>
                </NavLink>
              ) : (
                <NavLink
                  to="/login"
                  className={({ isActive }) =>
                    `inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 font-mono text-xs uppercase tracking-[0.04em] transition-colors ${
                      isActive
                        ? 'border-ink bg-primary text-primary-on'
                        : 'border-hairline-strong bg-surface-elevated text-ink hover:border-mute'
                    }`
                  }
                >
                  {t('nav.signIn')}
                </NavLink>
              )}
            </div>
          )}
        </div>
      </div>
    </header>
  )
}
