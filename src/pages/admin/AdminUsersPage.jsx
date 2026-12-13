import { useEffect, useState } from 'react'
import Icon from '../../components/Icon.jsx'
import Badge from '../../components/ui/Badge.jsx'
import Button from '../../components/ui/Button.jsx'
import { adminApi } from '../../lib/adminApi.js'

function formatDateTime(iso) {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleString('ru-RU', { dateStyle: 'short', timeStyle: 'short' })
}

export default function AdminUsersPage({ admin, onApiError }) {
  const [searchInput, setSearchInput] = useState('')
  const [query, setQuery] = useState({ q: '', status: 'all', role: 'all', page: 1 })
  const [reloadTick, setReloadTick] = useState(0)
  const [listState, setListState] = useState({ loading: true, users: [], pagination: null, error: '' })

  const [selectedId, setSelectedId] = useState(null)
  const [detailState, setDetailState] = useState({ userId: null, data: null, error: '' })

  const [blockModalUser, setBlockModalUser] = useState(null)
  const [blockReason, setBlockReason] = useState('')
  const [actionBusy, setActionBusy] = useState(false)
  const [actionNotice, setActionNotice] = useState('')

  useEffect(() => {
    let active = true
    adminApi
      .listUsers({ ...query, limit: 20 })
      .then((res) => {
        if (active) {
          setListState({ loading: false, users: res.users ?? [], pagination: res.pagination ?? null, error: '' })
        }
      })
      .catch((err) => {
        if (active) {
          onApiError(err)
          setListState((prev) => ({ ...prev, loading: false, error: err?.message || 'Ошибка загрузки пользователей' }))
        }
      })
    return () => {
      active = false
    }
  }, [query, reloadTick, onApiError])

  useEffect(() => {
    if (!selectedId) return undefined
    let active = true
    const target = selectedId

    adminApi
      .getUser(target)
      .then((res) => {
        if (active) setDetailState({ userId: target, data: res, error: '' })
      })
      .catch((err) => {
        if (active) {
          onApiError(err)
          setDetailState({ userId: target, data: null, error: err?.message || 'Не удалось загрузить профиль' })
        }
      })
    return () => {
      active = false
    }
  }, [selectedId, reloadTick, onApiError])

  function canModifyBlock(targetUser) {
    if (!targetUser || targetUser.id === admin.id) return false
    if (targetUser.role === 'super_admin') return false
    if (targetUser.role === 'admin' && admin.role !== 'super_admin') return false
    return true
  }

  async function handleConfirmBlock(e) {
    e.preventDefault()
    if (!blockModalUser || blockReason.trim().length < 3) return
    setActionBusy(true)
    setActionNotice('')
    try {
      await adminApi.blockUser(blockModalUser.id, blockReason.trim())
      setBlockModalUser(null)
      setBlockReason('')
      setActionNotice('Пользователь заблокирован, все активные сессии отозваны.')
      setReloadTick((t) => t + 1)
    } catch (err) {
      if (!onApiError(err)) {
        setActionNotice(err?.message || 'Не удалось заблокировать пользователя')
      }
    } finally {
      setActionBusy(false)
    }
  }

  async function handleUnblock(targetUser) {
    setActionBusy(true)
    setActionNotice('')
    try {
      await adminApi.unblockUser(targetUser.id)
      setActionNotice('Пользователь разблокирован.')
      setReloadTick((t) => t + 1)
    } catch (err) {
      if (!onApiError(err)) {
        setActionNotice(err?.message || 'Не удалось разблокировать пользователя')
      }
    } finally {
      setActionBusy(false)
    }
  }

  function handleSearchSubmit(e) {
    e.preventDefault()
    setQuery((prev) => ({ ...prev, q: searchInput.trim(), page: 1 }))
  }

  const detailLoading = Boolean(selectedId && detailState.userId !== selectedId)
  const detailData = selectedId && detailState.userId === selectedId ? detailState.data : null

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-xs uppercase tracking-[0.06em] text-mute">УПРАВЛЕНИЕ · ПОЛЬЗОВАТЕЛИ</p>
          <h1 className="mt-2 font-display text-4xl font-normal leading-none text-ink">Пользователи</h1>
        </div>
        {listState.pagination && (
          <p className="font-mono text-xs text-mute">Всего найдено: {listState.pagination.total}</p>
        )}
      </div>

      {/* Filters */}
      <form
        onSubmit={handleSearchSubmit}
        className="flex flex-wrap items-center gap-3 rounded-xl border border-hairline-strong bg-surface-card p-4"
      >
        <div className="relative min-w-[220px] flex-1">
          <Icon name="search" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-mute" />
          <input
            type="search"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Поиск по email, имени или UUID…"
            className="h-10 w-full rounded-lg border border-hairline-strong bg-surface-deep pr-3 pl-9 text-sm text-ink placeholder:text-stone focus:border-ink focus:outline-none"
          />
        </div>

        <select
          value={query.status}
          onChange={(e) => setQuery((p) => ({ ...p, status: e.target.value, page: 1 }))}
          aria-label="Статус"
          className="h-10 rounded-lg border border-hairline-strong bg-surface-deep px-3 text-sm text-ink focus:border-ink focus:outline-none"
        >
          <option value="all">Все статусы</option>
          <option value="active">Активные</option>
          <option value="blocked">Заблокированные</option>
        </select>

        <select
          value={query.role}
          onChange={(e) => setQuery((p) => ({ ...p, role: e.target.value, page: 1 }))}
          aria-label="Роль"
          className="h-10 rounded-lg border border-hairline-strong bg-surface-deep px-3 text-sm text-ink focus:border-ink focus:outline-none"
        >
          <option value="all">Все роли</option>
          <option value="user">user</option>
          <option value="moderator">moderator</option>
          <option value="admin">admin</option>
          <option value="super_admin">super_admin</option>
        </select>

        <Button type="submit" variant="secondary" className="h-10 px-4 text-sm">
          Найти
        </Button>
      </form>

      {actionNotice && (
        <div className="rounded-xl border border-hairline-strong bg-surface-elevated px-4 py-3 text-sm text-ink" role="status">
          {actionNotice}
        </div>
      )}

      {listState.error && (
        <div className="rounded-xl border border-signal/60 bg-signal-tint px-4 py-3 text-sm text-ink" role="alert">
          {listState.error}
        </div>
      )}

      {/* Main split: users table + optional attempt history detail panel */}
      <div className={`grid gap-6 ${selectedId ? 'xl:grid-cols-[1.35fr_1fr]' : 'grid-cols-1'}`}>
        <div className="overflow-hidden rounded-xl border border-hairline-strong bg-surface-card">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-hairline-strong bg-surface-deep font-mono text-[11px] uppercase tracking-[0.05em] text-mute">
                <tr>
                  <th className="px-4 py-3">Пользователь</th>
                  <th className="px-4 py-3">Роль</th>
                  <th className="px-4 py-3">Попытки</th>
                  <th className="px-4 py-3">Статус</th>
                  <th className="px-4 py-3 text-right">Действия</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline">
                {listState.loading && (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center font-mono text-xs text-mute">
                      Загрузка…
                    </td>
                  </tr>
                )}
                {!listState.loading && listState.users.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-sm text-mute">
                      Пользователи не найдены.
                    </td>
                  </tr>
                )}
                {!listState.loading &&
                  listState.users.map((u) => {
                    const isSelected = selectedId === u.id
                    return (
                      <tr
                        key={u.id}
                        className={`transition-colors hover:bg-surface-elevated ${isSelected ? 'bg-white/[0.06]' : ''}`}
                      >
                        <td className="px-4 py-3">
                          <button
                            type="button"
                            onClick={() => setSelectedId(isSelected ? null : u.id)}
                            className="text-left"
                          >
                            <p className="font-medium text-ink">{u.displayName || 'Без имени'}</p>
                            <p className="font-mono text-xs text-ash">{u.email || u.id.slice(0, 12)}</p>
                          </button>
                        </td>
                        <td className="px-4 py-3">
                          <Badge variant={u.role === 'super_admin' ? 'danger' : u.role === 'user' ? 'neutral' : 'info'}>
                            {u.role}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-charcoal">
                          {u.attemptsCount} · {u.completedSimulationsCount}/3 мод.
                        </td>
                        <td className="px-4 py-3">
                          {u.blockedAt ? (
                            <Badge variant="danger">Заблокирован</Badge>
                          ) : (
                            <Badge variant="success">Активен</Badge>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setSelectedId(isSelected ? null : u.id)}
                              className="rounded-lg border border-hairline-strong px-2.5 py-1.5 font-mono text-[11px] uppercase text-charcoal hover:border-mute hover:text-ink"
                            >
                              {isSelected ? 'Скрыть' : 'Прогресс'}
                            </button>
                            {canModifyBlock(u) &&
                              (u.blockedAt ? (
                                <button
                                  type="button"
                                  disabled={actionBusy}
                                  onClick={() => handleUnblock(u)}
                                  className="rounded-lg border border-safe/50 bg-safe-tint px-2.5 py-1.5 font-mono text-[11px] uppercase text-safe hover:bg-safe/25"
                                >
                                  Разблок.
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  disabled={actionBusy}
                                  onClick={() => {
                                    setBlockModalUser(u)
                                    setBlockReason('')
                                  }}
                                  className="rounded-lg border border-signal/50 bg-signal-tint px-2.5 py-1.5 font-mono text-[11px] uppercase text-signal hover:bg-signal/25"
                                >
                                  Блок
                                </button>
                              ))}
                          </div>
                        </td>
                      </tr>
                    )
                  })}
              </tbody>
            </table>
          </div>

          {listState.pagination && listState.pagination.totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-hairline px-4 py-3 font-mono text-xs text-mute">
              <span>
                Стр. {listState.pagination.page} / {listState.pagination.totalPages}
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={query.page <= 1}
                  onClick={() => setQuery((p) => ({ ...p, page: p.page - 1 }))}
                  className="rounded-lg border border-hairline-strong px-3 py-1 text-ink disabled:opacity-40"
                >
                  Назад
                </button>
                <button
                  type="button"
                  disabled={query.page >= listState.pagination.totalPages}
                  onClick={() => setQuery((p) => ({ ...p, page: p.page + 1 }))}
                  className="rounded-lg border border-hairline-strong px-3 py-1 text-ink disabled:opacity-40"
                >
                  Далее
                </button>
              </div>
            </div>
          )}
        </div>

        {/* User progress (attempts & AI calls) detail drawer */}
        {selectedId && (
          <div className="space-y-4 rounded-xl border border-hairline-strong bg-surface-card p-5">
            <div className="flex items-start justify-between gap-2 border-b border-hairline pb-4">
              <div>
                <p className="font-mono text-[11px] uppercase tracking-[0.05em] text-mute">КАРТОЧКА ПОЛЬЗОВАТЕЛЯ</p>
                <h2 className="mt-1 font-display text-2xl font-normal text-ink">
                  {detailData?.user?.displayName || 'Загрузка…'}
                </h2>
                <p className="font-mono text-xs text-ash">{detailData?.user?.email || selectedId}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedId(null)}
                aria-label="Закрыть карточку"
                className="flex size-8 items-center justify-center rounded-lg border border-hairline-strong text-mute hover:text-ink"
              >
                <Icon name="close" className="size-4" />
              </button>
            </div>

            {detailLoading && <p className="font-mono text-xs text-mute">Загрузка истории попыток…</p>}
            {detailState.error && <p className="text-sm text-signal">{detailState.error}</p>}

            {detailData && (
              <div className="space-y-5">
                {detailData.user.blockedAt && (
                  <div className="rounded-lg border border-signal/50 bg-signal-tint p-3 text-xs text-ink">
                    <p className="font-mono uppercase text-signal">Заблокирован: {formatDateTime(detailData.user.blockedAt)}</p>
                    <p className="mt-1 text-body">{detailData.user.blockedReason}</p>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3 font-mono text-xs">
                  <div className="rounded-lg border border-hairline bg-surface-deep p-3">
                    <p className="text-ash">Язык</p>
                    <p className="mt-1 uppercase text-ink">{detailData.user.locale}</p>
                  </div>
                  <div className="rounded-lg border border-hairline bg-surface-deep p-3">
                    <p className="text-ash">Последний вход</p>
                    <p className="mt-1 text-ink">{formatDateTime(detailData.user.lastSignInAt)}</p>
                  </div>
                </div>

                <div className="space-y-2">
                  <p className="font-mono text-xs uppercase tracking-[0.05em] text-mute">
                    Попытки симуляций ({detailData.attempts.length})
                  </p>
                  {detailData.attempts.length === 0 ? (
                    <p className="text-xs text-ash">Попыток пока нет.</p>
                  ) : (
                    <ul className="max-h-72 space-y-2 overflow-y-auto pr-1">
                      {detailData.attempts.map((a) => (
                        <li
                          key={a.id}
                          className="rounded-lg border border-hairline bg-surface-deep px-3 py-2.5 text-xs"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-medium text-ink">
                              {a.simulationId} {a.attemptNumber ? `#${a.attemptNumber}` : ''}
                            </span>
                            <span className="font-mono text-ink">
                              {a.score} / {a.maxScore}
                            </span>
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-2 font-mono text-[11px] text-ash">
                            <span>{a.locale.toUpperCase()}</span>
                            <span>·</span>
                            <span>{a.source}</span>
                            {a.durationMs && (
                              <>
                                <span>·</span>
                                <span>{Math.round(a.durationMs / 1000)}с</span>
                              </>
                            )}
                            <span>·</span>
                            <span>{formatDateTime(a.completedAt)}</span>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="space-y-2">
                  <p className="font-mono text-xs uppercase tracking-[0.05em] text-mute">
                    AI-звонки ({detailData.aiCalls.length})
                  </p>
                  {detailData.aiCalls.length === 0 ? (
                    <p className="text-xs text-ash">AI-звонков пока нет.</p>
                  ) : (
                    <ul className="max-h-48 space-y-2 overflow-y-auto pr-1">
                      {detailData.aiCalls.map((c) => (
                        <li
                          key={c.id}
                          className="flex items-center justify-between gap-2 rounded-lg border border-hairline bg-surface-deep px-3 py-2 text-xs"
                        >
                          <div>
                            <p className="text-ink">{c.personaId}</p>
                            <p className="font-mono text-[11px] text-ash">{formatDateTime(c.createdAt)}</p>
                          </div>
                          <div className="text-right">
                            <Badge variant={c.status === 'safe' ? 'success' : c.status === 'scammed' ? 'danger' : 'neutral'}>
                              {c.status}
                            </Badge>
                            {c.score !== null && <p className="mt-1 font-mono text-[11px] text-ink">{c.score}/30</p>}
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Block user modal */}
      {blockModalUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs" role="dialog" aria-modal="true">
          <form
            onSubmit={handleConfirmBlock}
            className="w-full max-w-md space-y-4 rounded-2xl border border-signal/50 bg-surface-card p-6"
          >
            <div className="flex items-center gap-2.5 text-signal">
              <Icon name="ban" className="size-5" />
              <h2 className="font-display text-2xl font-normal text-ink">Блокировка пользователя</h2>
            </div>
            <p className="text-sm text-charcoal">
              Аккаунт <span className="font-mono text-ink">{blockModalUser.email || blockModalUser.id}</span> будет
              заблокирован, а все его активные сессии немедленно отозваны. Требуется свежий Google re-auth.
            </p>
            <div className="space-y-1.5">
              <label htmlFor="block-reason" className="block font-mono text-xs uppercase text-mute">
                Причина блокировки (минимум 3 символа)
              </label>
              <textarea
                id="block-reason"
                required
                minLength={3}
                maxLength={300}
                rows={3}
                value={blockReason}
                onChange={(e) => setBlockReason(e.target.value)}
                placeholder="Например: злоупотребление AI-квотами / спам"
                className="w-full rounded-lg border border-hairline-strong bg-surface-deep p-3 text-sm text-ink placeholder:text-stone focus:border-ink focus:outline-none"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="secondary" className="h-10 px-4 text-sm" onClick={() => setBlockModalUser(null)}>
                Отмена
              </Button>
              <Button type="submit" variant="danger" disabled={actionBusy || blockReason.trim().length < 3} className="h-10 px-4 text-sm">
                Заблокировать
              </Button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
