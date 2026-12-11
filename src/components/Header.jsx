import { Link, NavLink } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'
import { t } from '../i18n/index.js'
import Icon from './Icon.jsx'

const links = [
  { to: '/', label: 'nav.home', end: true },
  { to: '/simulations', label: 'nav.simulations', end: false },
  { to: '/progress', label: 'nav.progress', end: true },
]

export default function Header() {
  const { user, profile, loading, isAuthConfigured } = useAuth()
  const accountLabel = profile?.displayName || user?.email?.split('@')[0] || t('nav.account')

  return (
    <header className="border-b border-hairline-strong bg-canvas/90 backdrop-blur-sm">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-x-6 gap-y-3 px-4 py-4 sm:px-6">
        <Link
          to="/"
          className="inline-flex items-baseline gap-3 rounded-md py-0.5 font-display text-2xl font-normal uppercase tracking-[0.04em] text-ink transition-opacity hover:opacity-85"
        >
          <span>{t('app.wordmark')}</span>
          <span className="hidden font-mono text-xs uppercase tracking-[0.06em] text-mute sm:inline">
            {t('app.cityTag')}
          </span>
        </Link>
        <nav aria-label={t('nav.label')}>
          <ul className="flex flex-wrap items-center gap-1.5">
            {links.map((link) => (
              <li key={link.to}>
                <NavLink
                  to={link.to}
                  end={link.end}
                  className={({ isActive }) =>
                    `block rounded-lg px-3.5 py-2 text-sm font-medium transition-colors sm:text-base ${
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

            {isAuthConfigured && !loading && (
              <li className="ml-1">
                {user ? (
                  <NavLink
                    to="/account"
                    className={({ isActive }) =>
                      `inline-flex max-w-40 items-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium transition-colors ${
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
                      `inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 font-mono text-xs uppercase tracking-[0.04em] transition-colors ${
                        isActive
                          ? 'border-ink bg-primary text-primary-on'
                          : 'border-hairline-strong bg-surface-elevated text-ink hover:border-mute'
                      }`
                    }
                  >
                    {t('nav.signIn')}
                  </NavLink>
                )}
              </li>
            )}
          </ul>
        </nav>
      </div>
    </header>
  )
}
