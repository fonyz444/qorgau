import { useEffect } from 'react'
import { Link, Outlet, useLocation } from 'react-router-dom'
import { useLocale } from '../context/LocaleContext.jsx'
import Header from './Header.jsx'

export default function Layout() {
  const { pathname } = useLocation()
  const { t } = useLocale()

  // Start every new page at the top.
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])

  const isThreatView = pathname.startsWith('/simulations/')

  return (
    <div className={`flex min-h-screen flex-col bg-canvas ${isThreatView ? 'q-glow-signal' : 'q-glow-ink'}`}>
      <a
        href="#main"
        className="sr-only z-50 rounded-lg bg-primary px-4 py-2 font-medium text-primary-on focus:not-sr-only focus:absolute focus:top-3 focus:left-3"
      >
        {t('app.skipToContent')}
      </a>
      <Header />
      <main id="main" tabIndex={-1} className="mx-auto w-full max-w-5xl flex-1 px-4 py-10 focus:outline-none sm:px-6 sm:py-14">
        <Outlet />
      </main>
      <footer className="border-t border-hairline-strong bg-canvas">
        <div className="mx-auto flex max-w-5xl flex-col gap-3 px-4 py-6 sm:flex-row sm:items-center sm:justify-between sm:px-6">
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
  )
}
