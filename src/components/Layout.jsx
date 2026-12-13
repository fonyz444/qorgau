import { useEffect, useState } from 'react'
import { Link, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import Icon from './Icon.jsx'
import Sidebar from './Sidebar.jsx'

const SIDEBAR_STORAGE_KEY = 'qorgau.sidebar.collapsed'

function readSidebarCollapsed() {
  try {
    return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === '1'
  } catch {
    return false
  }
}

export default function Layout() {
  const { pathname } = useLocation()
  const { user } = useAuth()
  const { locale, t } = useLocale()

  const [collapsed, setCollapsed] = useState(() => readSidebarCollapsed())
  const [mobileOpen, setMobileOpen] = useState(false)

  // Start every new page at the top.
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])

  // Close mobile drawer on Escape.
  useEffect(() => {
    if (!mobileOpen) return undefined
    function onKeyDown(e) {
      if (e.key === 'Escape') setMobileOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [mobileOpen])

  function handleToggleCollapse() {
    setCollapsed((prev) => {
      const next = !prev
      try {
        window.localStorage.setItem(SIDEBAR_STORAGE_KEY, next ? '1' : '0')
      } catch {
        // ignore storage errors
      }
      return next
    })
  }

  const isThreatView = pathname.startsWith('/simulations/') || pathname === '/ai-call'

  return (
    <div className={`min-h-screen bg-canvas ${isThreatView ? 'q-glow-signal' : 'q-glow-ink'}`}>
      <a
        href="#main"
        className="sr-only z-50 rounded-lg bg-primary px-4 py-2 font-medium text-primary-on focus:not-sr-only focus:absolute focus:top-3 focus:left-3"
      >
        {t('app.skipToContent')}
      </a>

      {/* Compact mobile top bar (< lg) */}
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-hairline-strong bg-canvas/90 px-4 backdrop-blur-sm lg:hidden">
        <div className="flex items-center gap-3">
          <button
            type="button"
            data-testid="mobile-menu-toggle"
            onClick={() => setMobileOpen(true)}
            aria-label={t('nav.openMenu')}
            aria-expanded={mobileOpen}
            className="flex size-9 items-center justify-center rounded-xl border border-hairline-strong bg-surface-card text-ink transition-colors hover:border-mute hover:bg-surface-elevated"
          >
            <Icon name="menu" className="size-5" />
          </button>
          <Link to="/" className="inline-flex items-center gap-2.5">
            <span className="flex size-8 items-center justify-center rounded-lg border border-hairline-strong bg-surface-elevated text-ink">
              <Icon name="shield" className="size-4" />
            </span>
            <span className="font-display text-xl font-normal uppercase tracking-[0.06em] text-ink">
              {t('app.wordmark')}
            </span>
          </Link>
        </div>

        <Link
          to={user ? '/account' : '/progress'}
          aria-label={t('nav.account')}
          className="inline-flex h-9 items-center gap-2 rounded-xl border border-hairline-strong bg-surface-card px-2.5 font-mono text-xs uppercase text-ink transition-colors hover:border-mute"
        >
          <Icon name="user" className="size-4 text-mute" />
          <span>{locale}</span>
        </Link>
      </header>

      {/* Mobile slide-over drawer — flush to viewport top/left/bottom */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true" aria-label={t('nav.label')}>
          <button
            type="button"
            aria-label={t('nav.closeMenu')}
            onClick={() => setMobileOpen(false)}
            className="fixed inset-0 bg-black/65 backdrop-blur-xs"
          />
          <div className="relative z-10 h-full">
            <Sidebar isMobileDrawer onNavigate={() => setMobileOpen(false)} />
          </div>
        </div>
      )}

      {/* Desktop floating sidebar (anchored left) + full-width main content shell */}
      <div className="flex min-h-screen w-full">
        <div className="hidden shrink-0 p-4 pr-0 lg:block">
          <div className="sticky top-4 h-[calc(100vh-2rem)]">
            <Sidebar collapsed={collapsed} onToggleCollapse={handleToggleCollapse} />
          </div>
        </div>

        <div className="flex min-w-0 flex-1 flex-col">
          <main
            id="main"
            tabIndex={-1}
            className="w-full max-w-[1600px] flex-1 px-4 py-8 focus:outline-none sm:px-8 sm:py-10 lg:px-10 lg:pt-8 xl:px-12"
          >
            <Outlet />
          </main>

          <footer className="border-t border-hairline bg-canvas/60">
            <div className="flex w-full max-w-[1600px] flex-col gap-3 px-4 py-6 sm:flex-row sm:items-center sm:justify-between sm:px-8 lg:px-10 xl:px-12">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                <p className="font-mono text-xs uppercase tracking-[0.04em] text-mute">{t('app.footerTag')}</p>
                <Link
                  to="/privacy"
                  className="font-mono text-xs uppercase tracking-[0.04em] text-ash underline-offset-4 transition-colors hover:text-ink hover:underline"
                >
                  {t('app.privacyLink')}
                </Link>
              </div>
              <p className="text-sm text-ash">{t('app.footer')}</p>
            </div>
          </footer>
        </div>
      </div>
    </div>
  )
}
