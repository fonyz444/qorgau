import { useState } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import Icon from '../../components/Icon.jsx'
import Badge from '../../components/ui/Badge.jsx'
import Button from '../../components/ui/Button.jsx'
import { useAuth } from '../../context/AuthContext.jsx'

const NAV_GROUPS = [
  {
    id: 'analytics',
    items: [{ to: '/admin', label: 'Аналитика', icon: 'barChart', end: true, roles: ['super_admin', 'admin', 'moderator'] }],
  },
  {
    id: 'management',
    items: [
      { to: '/admin/users', label: 'Пользователи', icon: 'users', roles: ['super_admin', 'admin'] },
      { to: '/admin/content', label: 'Контент и модерация', icon: 'layers', roles: ['super_admin', 'admin', 'moderator'] },
      { to: '/admin/logs', label: 'Логи и аудит', icon: 'fileText', roles: ['super_admin', 'admin'] },
      { to: '/admin/roles', label: 'Роли доступа', icon: 'key', roles: ['super_admin'] },
    ],
  },
]

const ROLE_LABELS = {
  super_admin: 'SUPER ADMIN',
  admin: 'ADMIN',
  moderator: 'MODERATOR',
}

function formatTimeShort(iso) {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

export default function AdminLayout({ admin, reauthPrompt, onDismissReauth, onReauth, onOpenSecurity, children }) {
  const { signOut } = useAuth()
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)

  async function handleSignOut() {
    await signOut()
    navigate('/', { replace: true })
  }

  function renderNav(isMobile = false) {
    const compact = !isMobile && collapsed
    return (
      <aside
        aria-label="Навигация админ-панели"
        className={`relative flex h-full flex-col bg-[#0c0c0f] transition-[width] duration-200 ${
          isMobile
            ? 'w-[276px] rounded-r-[26px] border-r border-white/[0.16]'
            : `rounded-[24px] border border-white/[0.12] ${compact ? 'w-[76px]' : 'w-[252px]'}`
        }`}
      >
        {!isMobile && (
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={compact ? 'Развернуть панель' : 'Свернуть панель'}
            className="absolute top-[22px] -right-3.5 z-20 flex size-7 items-center justify-center rounded-full border border-white/[0.18] bg-[#1a1a20] text-ink transition-colors hover:border-white/35 hover:bg-[#262630]"
          >
            <Icon name="chevronLeft" className={`size-3.5 transition-transform ${compact ? 'rotate-180' : ''}`} />
          </button>
        )}

        <div className={`flex h-[72px] shrink-0 items-center ${compact ? 'justify-center px-3' : 'justify-between px-4'}`}>
          <Link to="/admin" onClick={() => setMobileOpen(false)} className="inline-flex min-w-0 items-center gap-2.5">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-xl border border-signal/40 bg-signal-tint text-signal">
              <Icon name="shield" className="size-4" />
            </span>
            {!compact && (
              <div className="min-w-0">
                <span className="block truncate font-display text-lg uppercase leading-none tracking-[0.06em] text-ink">
                  QORGAU
                </span>
                <span className="mt-0.5 block font-mono text-[10px] uppercase tracking-[0.08em] text-mute">
                  ADMIN CONSOLE
                </span>
              </div>
            )}
          </Link>

          {isMobile && (
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Закрыть меню"
              className="flex size-8 items-center justify-center rounded-full border border-white/[0.14] bg-white/[0.06] text-charcoal hover:text-ink"
            >
              <Icon name="close" className="size-4" />
            </button>
          )}
        </div>

        <nav className="flex-1 space-y-4 overflow-y-auto px-3 py-2">
          {NAV_GROUPS.map((group, idx) => {
            const visibleItems = group.items.filter((item) => item.roles.includes(admin.role))
            if (visibleItems.length === 0) return null
            return (
              <div key={group.id}>
                {idx > 0 && <div className={`mb-4 h-px bg-white/[0.10] ${compact ? 'mx-auto w-8' : 'mx-2'}`} />}
                <ul className="space-y-1.5">
                  {visibleItems.map((item) => (
                    <li key={item.to}>
                      <NavLink
                        to={item.to}
                        end={Boolean(item.end)}
                        onClick={() => setMobileOpen(false)}
                        title={compact ? item.label : undefined}
                        className={({ isActive }) =>
                          `group flex items-center rounded-xl text-sm transition-colors ${
                            compact ? 'mx-auto size-11 justify-center' : 'h-10 gap-3 px-3'
                          } ${
                            isActive
                              ? 'bg-white/[0.14] font-medium text-ink shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]'
                              : 'text-mute hover:bg-white/[0.06] hover:text-ink'
                          }`
                        }
                      >
                        <Icon name={item.icon} className="size-[19px] shrink-0" />
                        {!compact && <span className="truncate">{item.label}</span>}
                      </NavLink>
                    </li>
                  ))}
                </ul>
              </div>
            )
          })}
        </nav>

        <div className="mt-auto space-y-1.5 border-t border-hairline px-3 py-3.5">
          <Link
            to="/"
            className={`flex items-center rounded-xl text-sm text-mute transition-colors hover:bg-white/[0.06] hover:text-ink ${
              compact ? 'mx-auto size-10 justify-center' : 'h-10 gap-3 px-3'
            }`}
            title={compact ? 'На сайт' : undefined}
          >
            <Icon name="arrowLeft" className="size-4 shrink-0" />
            {!compact && <span>На сайт QORGAU</span>}
          </Link>
          <button
            type="button"
            onClick={handleSignOut}
            className={`flex items-center rounded-xl text-sm text-mute transition-colors hover:bg-signal/15 hover:text-[#ff9399] ${
              compact ? 'mx-auto size-10 justify-center' : 'h-10 w-full gap-3 px-3'
            }`}
            title={compact ? 'Выйти' : undefined}
          >
            <Icon name="logout" className="size-4 shrink-0" />
            {!compact && <span>Выйти (глобально)</span>}
          </button>
        </div>
      </aside>
    )
  }

  return (
    <div className="min-h-screen bg-canvas q-glow-ink">
      {/* Mobile top bar */}
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-hairline-strong bg-canvas/90 px-4 backdrop-blur-sm lg:hidden">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label="Открыть меню админки"
            className="flex size-9 items-center justify-center rounded-xl border border-hairline-strong bg-surface-card text-ink"
          >
            <Icon name="menu" className="size-5" />
          </button>
          <span className="font-display text-lg uppercase tracking-[0.06em] text-ink">QORGAU ADMIN</span>
        </div>
        <Badge variant="info">{ROLE_LABELS[admin.role] || admin.role}</Badge>
      </header>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true">
          <button
            type="button"
            aria-label="Закрыть меню"
            onClick={() => setMobileOpen(false)}
            className="fixed inset-0 bg-black/70 backdrop-blur-xs"
          />
          <div className="relative z-10 h-full">{renderNav(true)}</div>
        </div>
      )}

      <div className="flex min-h-screen w-full">
        {/* Desktop left rail */}
        <div className="hidden shrink-0 p-4 pr-0 lg:block">
          <div className="sticky top-4 h-[calc(100vh-2rem)]">{renderNav(false)}</div>
        </div>

        {/* Workspace column */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Top security & session strip (Reference 1 ergonomics in QORGAU obsidian style) */}
          <div className="border-b border-hairline bg-canvas/80 px-4 py-3 sm:px-8 lg:px-10">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <Badge variant={admin.role === 'super_admin' ? 'danger' : admin.role === 'admin' ? 'success' : 'neutral'}>
                  <Icon name="shield" className="size-3.5" />
                  {ROLE_LABELS[admin.role] || admin.role}
                </Badge>
                <span className="font-mono text-xs text-mute">{admin.email}</span>
                <span className="hidden font-mono text-xs text-stone sm:inline">·</span>
                <span className="hidden font-mono text-xs text-ash sm:inline">
                  Сессия до {formatTimeShort(admin.sessionExpiresAt)}
                </span>
                <span className="hidden font-mono text-xs text-ash md:inline">
                  · AAL: {String(admin.aal || 'aal1').toUpperCase()}
                  {admin.requireMfa ? ' (MFA ON)' : ' (MFA OFF)'}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onOpenSecurity}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-hairline-strong bg-surface-elevated px-3 font-mono text-[11px] uppercase tracking-[0.04em] text-charcoal transition-colors hover:border-mute hover:text-ink"
                  title="Задать пароль для входа в админку и настроить Google Authenticator (2FA)"
                >
                  <Icon name="key" className="size-3.5" />
                  Пароль и 2FA
                </button>
                <button
                  type="button"
                  onClick={() => onReauth(pathname)}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-hairline-strong bg-surface-elevated px-3 font-mono text-[11px] uppercase tracking-[0.04em] text-charcoal transition-colors hover:border-mute hover:text-ink"
                  title="Обновить подтверждение для опасных действий (re-auth)"
                >
                  <Icon name="refresh" className="size-3.5" />
                  {admin.hasMfa || admin.authMethod === 'password' ? '2FA Re-auth' : 'Google Re-auth'}
                </button>
              </div>
            </div>
          </div>

          {/* Re-auth required banner when triggered by a dangerous action */}
          {reauthPrompt && (
            <div className="border-b border-signal/50 bg-signal-tint px-4 py-3 sm:px-8 lg:px-10" role="alert">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 text-sm text-ink">
                  <Icon name="warning" className="size-4 shrink-0 text-signal" />
                  <span>{reauthPrompt}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="primary"
                    className="h-9 px-3.5 text-xs"
                    onClick={() => onReauth(pathname)}
                  >
                    {admin.hasMfa || admin.authMethod === 'password' ? 'Подтвердить кодом 2FA' : 'Подтвердить через Google'}
                  </Button>
                  <button
                    type="button"
                    onClick={onDismissReauth}
                    className="rounded-lg border border-hairline-strong px-2.5 py-1.5 text-xs text-mute hover:text-ink"
                  >
                    Закрыть
                  </button>
                </div>
              </div>
            </div>
          )}

          <main className="w-full flex-1 px-4 py-6 sm:px-8 sm:py-8 lg:px-10">{children}</main>
        </div>
      </div>
    </div>
  )
}
