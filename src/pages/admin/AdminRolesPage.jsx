import { useEffect, useState } from 'react'
import Icon from '../../components/Icon.jsx'
import Badge from '../../components/ui/Badge.jsx'
import Button from '../../components/ui/Button.jsx'
import { adminApi } from '../../lib/adminApi.js'

export default function AdminRolesPage({ admin, onApiError }) {
  const [reloadTick, setReloadTick] = useState(0)
  const [state, setState] = useState({ loading: true, roles: [], error: '' })
  const [targetUserId, setTargetUserId] = useState('')
  const [targetRole, setTargetRole] = useState('moderator')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')

  const isSuperAdmin = admin.role === 'super_admin'

  useEffect(() => {
    let active = true
    adminApi
      .listRoles()
      .then((res) => {
        if (active) setState({ loading: false, roles: res.roles ?? [], error: '' })
      })
      .catch((err) => {
        if (active) {
          onApiError(err)
          setState({ loading: false, roles: [], error: err?.message || 'Ошибка загрузки ролей' })
        }
      })
    return () => {
      active = false
    }
  }, [reloadTick, onApiError])

  async function handleAssign(e) {
    e.preventDefault()
    if (!targetUserId.trim()) return
    setBusy(true)
    setNotice('')
    try {
      await adminApi.assignRole(targetUserId.trim(), targetRole)
      setTargetUserId('')
      setNotice('Роль назначена. Все активные сессии пользователя отозваны.')
      setReloadTick((t) => t + 1)
    } catch (err) {
      if (!onApiError(err)) setNotice(err?.message || 'Не удалось назначить роль')
    } finally {
      setBusy(false)
    }
  }

  async function handleRevoke(userId) {
    setBusy(true)
    setNotice('')
    try {
      await adminApi.revokeRole(userId)
      setNotice('Роль отозвана. Сессии пользователя завершены.')
      setReloadTick((t) => t + 1)
    } catch (err) {
      if (!onApiError(err)) setNotice(err?.message || 'Не удалось отозвать роль')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="font-mono text-xs uppercase tracking-[0.06em] text-mute">RBAC · ADMIN_ROLES + ADMIN_EMAILS</p>
        <h1 className="mt-2 font-display text-4xl font-normal leading-none text-ink">Роли доступа</h1>
        <p className="mt-2 max-w-2xl text-sm text-charcoal">
          Назначать и отзывать роли может только <code className="font-mono text-xs text-ink">super_admin</code> с
          подтверждённым Google re-auth. Для входа в админку email также должен быть добавлен в переменную окружения{' '}
          <code className="font-mono text-xs text-ink">ADMIN_EMAILS</code>.
        </p>
      </div>

      {notice && (
        <div className="rounded-xl border border-hairline-strong bg-surface-elevated px-4 py-3 text-sm text-ink" role="status">
          {notice}
        </div>
      )}

      {state.error && (
        <div className="rounded-xl border border-signal/60 bg-signal-tint px-4 py-3 text-sm text-ink" role="alert">
          {state.error}
        </div>
      )}

      {isSuperAdmin && (
        <form
          onSubmit={handleAssign}
          className="flex flex-wrap items-end gap-3 rounded-xl border border-hairline-strong bg-surface-card p-5"
        >
          <div className="min-w-[260px] flex-1 space-y-1.5">
            <label htmlFor="role-user-id" className="block font-mono text-xs uppercase text-mute">
              UUID пользователя (из раздела «Пользователи»)
            </label>
            <input
              id="role-user-id"
              required
              value={targetUserId}
              onChange={(e) => setTargetUserId(e.target.value)}
              placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
              className="h-10 w-full rounded-lg border border-hairline-strong bg-surface-deep px-3 font-mono text-xs text-ink placeholder:text-stone focus:border-ink focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="role-select" className="block font-mono text-xs uppercase text-mute">
              Роль
            </label>
            <select
              id="role-select"
              value={targetRole}
              onChange={(e) => setTargetRole(e.target.value)}
              className="h-10 rounded-lg border border-hairline-strong bg-surface-deep px-3 text-sm text-ink focus:border-ink focus:outline-none"
            >
              <option value="moderator">moderator (контент + агрегаты)</option>
              <option value="admin">admin (всё кроме ролей)</option>
              <option value="super_admin">super_admin (полный доступ)</option>
            </select>
          </div>

          <Button type="submit" disabled={busy || !targetUserId.trim()} className="h-10 px-4 text-sm">
            <Icon name="key" className="size-4" />
            Назначить роль
          </Button>
        </form>
      )}

      <div className="overflow-hidden rounded-xl border border-hairline-strong bg-surface-card">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-hairline-strong bg-surface-deep font-mono text-[11px] uppercase tracking-[0.05em] text-mute">
              <tr>
                <th className="px-4 py-3">Сотрудник</th>
                <th className="px-4 py-3">Роль</th>
                <th className="px-4 py-3">ADMIN_EMAILS</th>
                <th className="px-4 py-3 text-right">Действия</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-hairline">
              {state.loading && (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center font-mono text-xs text-mute">
                    Загрузка…
                  </td>
                </tr>
              )}
              {!state.loading &&
                state.roles.map((r) => (
                  <tr key={r.userId} className="hover:bg-surface-elevated">
                    <td className="px-4 py-3">
                      <p className="font-medium text-ink">{r.displayName || 'Без имени'}</p>
                      <p className="font-mono text-xs text-ash">{r.email || r.userId}</p>
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant={r.role === 'super_admin' ? 'danger' : r.role === 'admin' ? 'success' : 'info'}>
                        {r.role}
                      </Badge>
                    </td>
                    <td className="px-4 py-3">
                      {r.inAllowlist ? (
                        <Badge variant="success">В allowlist</Badge>
                      ) : (
                        <Badge variant="danger">Нет в ADMIN_EMAILS</Badge>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {isSuperAdmin && r.userId !== admin.id ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleRevoke(r.userId)}
                          className="rounded-lg border border-signal/50 bg-signal-tint px-3 py-1.5 font-mono text-[11px] uppercase text-signal hover:bg-signal/25"
                        >
                          Отозвать
                        </button>
                      ) : (
                        <span className="font-mono text-xs text-stone">{r.userId === admin.id ? 'Вы' : 'Только просмотр'}</span>
                      )}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
