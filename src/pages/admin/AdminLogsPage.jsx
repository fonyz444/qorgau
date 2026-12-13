import { useEffect, useState } from 'react'
import Badge from '../../components/ui/Badge.jsx'
import { adminApi } from '../../lib/adminApi.js'

const LOG_TABS = [
  { id: 'audit', label: 'Аудит админов' },
  { id: 'scam_checks', label: 'Сканер /check' },
  { id: 'ai_calls', label: 'AI-звонки' },
  { id: 'ai_usage', label: 'AI квоты (ai_usage)' },
]

function formatDateTime(iso) {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleString('ru-RU', { dateStyle: 'short', timeStyle: 'medium' })
}

export default function AdminLogsPage({ onApiError }) {
  const [tab, setTab] = useState('audit')
  const [page, setPage] = useState(1)
  const [filterValue, setFilterValue] = useState('all')
  const [state, setState] = useState({ loading: true, items: [], pagination: null, error: '' })
  const [expandedId, setExpandedId] = useState(null)

  useEffect(() => {
    let active = true
    const params = { page, limit: 20 }
    if (tab === 'scam_checks' && filterValue !== 'all') params.verdict = filterValue
    if (tab === 'ai_calls' && filterValue !== 'all') params.status = filterValue
    if (tab === 'ai_usage' && filterValue !== 'all') params.feature = filterValue

    const promise =
      tab === 'audit'
        ? adminApi.listAuditLog(params)
        : tab === 'scam_checks'
          ? adminApi.listScamChecks(params)
          : tab === 'ai_calls'
            ? adminApi.listAiCalls(params)
            : adminApi.listAiUsage(params)

    promise
      .then((res) => {
        if (active) setState({ loading: false, items: res.items ?? [], pagination: res.pagination ?? null, error: '' })
      })
      .catch((err) => {
        if (active) {
          onApiError(err)
          setState({ loading: false, items: [], pagination: null, error: err?.message || 'Ошибка загрузки логов' })
        }
      })

    return () => {
      active = false
    }
  }, [tab, page, filterValue, onApiError])

  function switchTab(nextTab) {
    setTab(nextTab)
    setPage(1)
    setFilterValue('all')
    setExpandedId(null)
    setState((p) => ({ ...p, loading: true, error: '' }))
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="font-mono text-xs uppercase tracking-[0.06em] text-mute">ЖУРНАЛЫ · APPEND-ONLY АУДИТ И AI-ЛОГИ</p>
        <h1 className="mt-2 font-display text-4xl font-normal leading-none text-ink">Логи и аудит</h1>
      </div>

      {/* Horizontal underline tabs */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-hairline-strong">
        <div className="flex flex-wrap gap-6">
          {LOG_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => switchTab(t.id)}
              className={`relative pb-3 text-sm font-medium transition-colors ${
                tab === t.id ? 'text-ink' : 'text-mute hover:text-ink'
              }`}
            >
              {t.label}
              {tab === t.id && <span className="absolute right-0 bottom-0 left-0 h-0.5 bg-ink" />}
            </button>
          ))}
        </div>

        {tab === 'scam_checks' && (
          <select
            value={filterValue}
            onChange={(e) => {
              setFilterValue(e.target.value)
              setPage(1)
            }}
            className="mb-2 h-8 rounded-lg border border-hairline-strong bg-surface-deep px-2.5 text-xs text-ink"
          >
            <option value="all">Все вердикты</option>
            <option value="scam">scam</option>
            <option value="suspicious">suspicious</option>
            <option value="safe">safe</option>
          </select>
        )}

        {tab === 'ai_calls' && (
          <select
            value={filterValue}
            onChange={(e) => {
              setFilterValue(e.target.value)
              setPage(1)
            }}
            className="mb-2 h-8 rounded-lg border border-hairline-strong bg-surface-deep px-2.5 text-xs text-ink"
          >
            <option value="all">Все статусы</option>
            <option value="safe">safe</option>
            <option value="scammed">scammed</option>
            <option value="ongoing">ongoing</option>
          </select>
        )}

        {tab === 'ai_usage' && (
          <select
            value={filterValue}
            onChange={(e) => {
              setFilterValue(e.target.value)
              setPage(1)
            }}
            className="mb-2 h-8 rounded-lg border border-hairline-strong bg-surface-deep px-2.5 text-xs text-ink"
          >
            <option value="all">Все AI-функции</option>
            <option value="scam_call">scam_call</option>
            <option value="check_scam">check_scam</option>
            <option value="generate_scenario">generate_scenario</option>
            <option value="tts">tts</option>
          </select>
        )}
      </div>

      {state.error && (
        <div className="rounded-xl border border-signal/60 bg-signal-tint px-4 py-3 text-sm text-ink" role="alert">
          {state.error}
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-hairline-strong bg-surface-card">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-hairline-strong bg-surface-deep font-mono text-[11px] uppercase tracking-[0.05em] text-mute">
              {tab === 'audit' && (
                <tr>
                  <th className="px-4 py-3">Время</th>
                  <th className="px-4 py-3">Действие</th>
                  <th className="px-4 py-3">Актор / Роль</th>
                  <th className="px-4 py-3">Цель</th>
                  <th className="px-4 py-3 text-right">Diff</th>
                </tr>
              )}
              {tab === 'scam_checks' && (
                <tr>
                  <th className="px-4 py-3">Время</th>
                  <th className="px-4 py-3">Вердикт / Риск</th>
                  <th className="px-4 py-3">Заголовок и превью (PII скрыт)</th>
                  <th className="px-4 py-3">Язык</th>
                </tr>
              )}
              {tab === 'ai_calls' && (
                <tr>
                  <th className="px-4 py-3">Время</th>
                  <th className="px-4 py-3">Легенда</th>
                  <th className="px-4 py-3">Исход</th>
                  <th className="px-4 py-3">Балл / Реплик</th>
                  <th className="px-4 py-3">Язык</th>
                </tr>
              )}
              {tab === 'ai_usage' && (
                <tr>
                  <th className="px-4 py-3">Время</th>
                  <th className="px-4 py-3">Функция</th>
                  <th className="px-4 py-3">User ID</th>
                </tr>
              )}
            </thead>
            <tbody className="divide-y divide-hairline">
              {state.loading && (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center font-mono text-xs text-mute">
                    Загрузка…
                  </td>
                </tr>
              )}
              {!state.loading && state.items.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-sm text-mute">
                    Записей пока нет.
                  </td>
                </tr>
              )}

              {!state.loading &&
                tab === 'audit' &&
                state.items.map((row) => (
                  <tr key={row.id} className="align-top hover:bg-surface-elevated">
                    <td className="px-4 py-3 font-mono text-xs whitespace-nowrap text-ash">
                      {formatDateTime(row.createdAt)}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-ink">{row.action}</td>
                    <td className="px-4 py-3">
                      <Badge variant={row.actorRole === 'super_admin' ? 'danger' : 'info'}>{row.actorRole}</Badge>
                      <p className="mt-1 font-mono text-[11px] text-ash">{String(row.actorId).slice(0, 12)}…</p>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-charcoal">
                      {row.targetType}
                      {row.targetId ? `: ${String(row.targetId).slice(0, 24)}` : ''}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => setExpandedId(expandedId === row.id ? null : row.id)}
                        className="rounded-lg border border-hairline-strong px-2.5 py-1 font-mono text-[11px] text-charcoal hover:text-ink"
                      >
                        {expandedId === row.id ? 'Скрыть' : 'JSON'}
                      </button>
                      {expandedId === row.id && (
                        <pre className="mt-2 max-w-md overflow-x-auto rounded-lg border border-hairline bg-surface-deep p-2.5 text-left font-mono text-[11px] text-charcoal">
                          {JSON.stringify({ diff: row.diff, ip: row.ip, requestId: row.requestId }, null, 2)}
                        </pre>
                      )}
                    </td>
                  </tr>
                ))}

              {!state.loading &&
                tab === 'scam_checks' &&
                state.items.map((row) => (
                  <tr key={row.id} className="hover:bg-surface-elevated">
                    <td className="px-4 py-3 font-mono text-xs whitespace-nowrap text-ash">
                      {formatDateTime(row.createdAt)}
                    </td>
                    <td className="px-4 py-3">
                      <Badge
                        variant={row.verdict === 'scam' ? 'danger' : row.verdict === 'suspicious' ? 'info' : 'success'}
                      >
                        {row.verdict} · {row.riskScore}
                      </Badge>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-ink">{row.headline || '—'}</p>
                      <p className="mt-0.5 line-clamp-2 text-xs text-charcoal">{row.inputPreview}</p>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs uppercase text-mute">{row.locale}</td>
                  </tr>
                ))}

              {!state.loading &&
                tab === 'ai_calls' &&
                state.items.map((row) => (
                  <tr key={row.id} className="hover:bg-surface-elevated">
                    <td className="px-4 py-3 font-mono text-xs whitespace-nowrap text-ash">
                      {formatDateTime(row.createdAt)}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-ink">{row.personaId}</td>
                    <td className="px-4 py-3">
                      <Badge variant={row.status === 'safe' ? 'success' : row.status === 'scammed' ? 'danger' : 'neutral'}>
                        {row.status}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-charcoal">
                      {row.score !== null ? `${row.score}/30` : '—'} · {row.userTurns} ходов
                    </td>
                    <td className="px-4 py-3 font-mono text-xs uppercase text-mute">{row.locale}</td>
                  </tr>
                ))}

              {!state.loading &&
                tab === 'ai_usage' &&
                state.items.map((row) => (
                  <tr key={row.id} className="hover:bg-surface-elevated">
                    <td className="px-4 py-3 font-mono text-xs whitespace-nowrap text-ash">
                      {formatDateTime(row.createdAt)}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-ink">{row.feature}</td>
                    <td className="px-4 py-3 font-mono text-xs text-ash">{row.userId}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>

        {state.pagination && state.pagination.totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-hairline px-4 py-3 font-mono text-xs text-mute">
            <span>
              Стр. {state.pagination.page} / {state.pagination.totalPages} (всего {state.pagination.total})
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="rounded-lg border border-hairline-strong px-3 py-1 text-ink disabled:opacity-40"
              >
                Назад
              </button>
              <button
                type="button"
                disabled={page >= state.pagination.totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="rounded-lg border border-hairline-strong px-3 py-1 text-ink disabled:opacity-40"
              >
                Далее
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
