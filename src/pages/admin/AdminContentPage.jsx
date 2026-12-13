import { useEffect, useState } from 'react'
import Icon from '../../components/Icon.jsx'
import Badge from '../../components/ui/Badge.jsx'
import Button from '../../components/ui/Button.jsx'
import { adminApi } from '../../lib/adminApi.js'

const SCENARIO_TEMPLATE = JSON.stringify(
  {
    en: {
      id: 'phishing-new-case',
      type: 'phishing',
      title: 'Suspicious SMS alert',
      sender: 'Bank',
      channel: 'sms',
      message: 'Your card will be blocked. Confirm details immediately.',
      linkText: 'bank-verify.example.net/check',
      options: [
        { text: 'Click the link', isCorrect: false, explanation: 'Never open links in urgent bank SMS.' },
        { text: 'Report via official app', isCorrect: true, explanation: 'Always verify and report in the official app.' },
      ],
      tips: ['Check the domain before clicking.'],
    },
  },
  null,
  2,
)

export default function AdminContentPage({ admin, onApiError }) {
  const [tab, setTab] = useState('scenarios') // 'scenarios' | 'simulations'
  const [reloadTick, setReloadTick] = useState(0)
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)

  // Scenarios state
  const [scenQuery, setScenQuery] = useState({ status: 'all', source: 'all', simulationId: '', q: '', page: 1 })
  const [scenState, setScenState] = useState({ loading: true, items: [], pagination: null, error: '' })
  const [scenModal, setScenModal] = useState(null) // { mode: 'create'|'edit', id, simulation_id, source, status, sort_order, contentJson }

  // Simulations state
  const [simState, setSimState] = useState({ loading: true, items: [], error: '' })
  const [simModal, setSimModal] = useState(null) // { mode: 'create'|'edit', id, icon, enabled, sort_order }

  const canDelete = admin.role === 'super_admin' || admin.role === 'admin'

  useEffect(() => {
    let active = true
    adminApi
      .listScenarios({ ...scenQuery, limit: 20 })
      .then((res) => {
        if (active) {
          setScenState({ loading: false, items: res.scenarios ?? [], pagination: res.pagination ?? null, error: '' })
        }
      })
      .catch((err) => {
        if (active) {
          onApiError(err)
          setScenState((p) => ({ ...p, loading: false, error: err?.message || 'Ошибка загрузки сценариев' }))
        }
      })
    return () => {
      active = false
    }
  }, [scenQuery, reloadTick, onApiError])

  useEffect(() => {
    let active = true
    adminApi
      .listSimulations()
      .then((res) => {
        if (active) setSimState({ loading: false, items: res.simulations ?? [], error: '' })
      })
      .catch((err) => {
        if (active) {
          onApiError(err)
          setSimState((p) => ({ ...p, loading: false, error: err?.message || 'Ошибка загрузки симуляций' }))
        }
      })
    return () => {
      active = false
    }
  }, [reloadTick, onApiError])

  async function handleQuickModerate(scenario, nextStatus) {
    setBusy(true)
    setNotice('')
    try {
      await adminApi.updateScenario(scenario.id, { status: nextStatus })
      setNotice(`Статус сценария «${scenario.id}» обновлён на ${nextStatus}.`)
      setReloadTick((t) => t + 1)
    } catch (err) {
      if (!onApiError(err)) setNotice(err?.message || 'Ошибка модерации')
    } finally {
      setBusy(false)
    }
  }

  async function handleSaveScenario(e) {
    e.preventDefault()
    if (!scenModal) return
    setBusy(true)
    setNotice('')
    try {
      const parsedContent = JSON.parse(scenModal.contentJson)
      if (scenModal.mode === 'create') {
        await adminApi.createScenario({
          id: scenModal.id.trim(),
          simulation_id: scenModal.simulation_id,
          source: scenModal.source,
          status: scenModal.status,
          sort_order: Number(scenModal.sort_order) || 0,
          content: parsedContent,
        })
        setNotice(`Сценарий «${scenModal.id.trim()}» создан.`)
      } else {
        await adminApi.updateScenario(scenModal.id, {
          simulation_id: scenModal.simulation_id,
          status: scenModal.status,
          sort_order: Number(scenModal.sort_order) || 0,
          content: parsedContent,
        })
        setNotice(`Сценарий «${scenModal.id}» сохранён.`)
      }
      setScenModal(null)
      setReloadTick((t) => t + 1)
    } catch (err) {
      if (!onApiError(err)) setNotice(err?.message || 'Проверьте корректность JSON и полей сценария')
    } finally {
      setBusy(false)
    }
  }

  async function handleDeleteScenario(id) {
    if (!window.confirm(`Удалить сценарий "${id}"? Это действие необратимо.`)) return
    setBusy(true)
    setNotice('')
    try {
      await adminApi.deleteScenario(id)
      setNotice(`Сценарий «${id}» удалён.`)
      setReloadTick((t) => t + 1)
    } catch (err) {
      if (!onApiError(err)) setNotice(err?.message || 'Ошибка удаления')
    } finally {
      setBusy(false)
    }
  }

  async function handleSaveSimulation(e) {
    e.preventDefault()
    if (!simModal) return
    setBusy(true)
    setNotice('')
    try {
      if (simModal.mode === 'create') {
        await adminApi.createSimulation({
          id: simModal.id.trim(),
          icon: simModal.icon.trim(),
          enabled: Boolean(simModal.enabled),
          sort_order: Number(simModal.sort_order) || 0,
        })
        setNotice(`Симуляция «${simModal.id.trim()}» создана.`)
      } else {
        await adminApi.updateSimulation(simModal.id, {
          icon: simModal.icon.trim(),
          enabled: Boolean(simModal.enabled),
          sort_order: Number(simModal.sort_order) || 0,
        })
        setNotice(`Симуляция «${simModal.id}» обновлена.`)
      }
      setSimModal(null)
      setReloadTick((t) => t + 1)
    } catch (err) {
      if (!onApiError(err)) setNotice(err?.message || 'Ошибка сохранения симуляции')
    } finally {
      setBusy(false)
    }
  }

  async function handleDeleteSimulation(id) {
    if (!window.confirm(`Удалить симуляцию "${id}" и все её сценарии?`)) return
    setBusy(true)
    setNotice('')
    try {
      await adminApi.deleteSimulation(id)
      setNotice(`Симуляция «${id}» удалена.`)
      setReloadTick((t) => t + 1)
    } catch (err) {
      if (!onApiError(err)) setNotice(err?.message || 'Ошибка удаления симуляции')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-xs uppercase tracking-[0.06em] text-mute">КОНТЕНТ · CRUD И МОДЕРАЦИЯ</p>
          <h1 className="mt-2 font-display text-4xl font-normal leading-none text-ink">Контент и модерация</h1>
        </div>
        <div className="flex gap-2">
          {tab === 'scenarios' ? (
            <Button
              type="button"
              className="h-10 px-4 text-sm"
              onClick={() =>
                setScenModal({
                  mode: 'create',
                  id: '',
                  simulation_id: 'phishing',
                  source: 'curated',
                  status: 'draft',
                  sort_order: 10,
                  contentJson: SCENARIO_TEMPLATE,
                })
              }
            >
              <Icon name="plus" className="size-4" />
              Новый сценарий
            </Button>
          ) : (
            <Button
              type="button"
              className="h-10 px-4 text-sm"
              onClick={() =>
                setSimModal({
                  mode: 'create',
                  id: '',
                  icon: 'shield',
                  enabled: true,
                  sort_order: 10,
                })
              }
            >
              <Icon name="plus" className="size-4" />
              Новая симуляция
            </Button>
          )}
        </div>
      </div>

      {/* Horizontal underline tabs (Reference 1 style in QORGAU palette) */}
      <div className="flex gap-6 border-b border-hairline-strong">
        {[
          { id: 'scenarios', label: 'Сценарии (вкл. AI)' },
          { id: 'simulations', label: 'Симуляции' },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`relative pb-3 text-sm font-medium transition-colors ${
              tab === item.id ? 'text-ink' : 'text-mute hover:text-ink'
            }`}
          >
            {item.label}
            {tab === item.id && <span className="absolute right-0 bottom-0 left-0 h-0.5 bg-ink" />}
          </button>
        ))}
      </div>

      {notice && (
        <div className="rounded-xl border border-hairline-strong bg-surface-elevated px-4 py-3 text-sm text-ink" role="status">
          {notice}
        </div>
      )}

      {tab === 'scenarios' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3 rounded-xl border border-hairline-strong bg-surface-card p-4">
            <select
              value={scenQuery.simulationId}
              onChange={(e) => setScenQuery((p) => ({ ...p, simulationId: e.target.value, page: 1 }))}
              className="h-9 rounded-lg border border-hairline-strong bg-surface-deep px-3 text-xs text-ink"
            >
              <option value="">Все модули</option>
              {simState.items.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.id}
                </option>
              ))}
            </select>

            <select
              value={scenQuery.status}
              onChange={(e) => setScenQuery((p) => ({ ...p, status: e.target.value, page: 1 }))}
              className="h-9 rounded-lg border border-hairline-strong bg-surface-deep px-3 text-xs text-ink"
            >
              <option value="all">Все статусы</option>
              <option value="published">published</option>
              <option value="draft">draft (на модерации)</option>
              <option value="archived">archived</option>
            </select>

            <select
              value={scenQuery.source}
              onChange={(e) => setScenQuery((p) => ({ ...p, source: e.target.value, page: 1 }))}
              className="h-9 rounded-lg border border-hairline-strong bg-surface-deep px-3 text-xs text-ink"
            >
              <option value="all">Все источники</option>
              <option value="curated">curated</option>
              <option value="ai_generated">ai_generated</option>
            </select>

            <input
              type="search"
              value={scenQuery.q}
              onChange={(e) => setScenQuery((p) => ({ ...p, q: e.target.value, page: 1 }))}
              placeholder="Фильтр по id или заголовку…"
              className="h-9 min-w-[200px] flex-1 rounded-lg border border-hairline-strong bg-surface-deep px-3 text-xs text-ink placeholder:text-stone"
            />
          </div>

          {scenState.error && (
            <div className="rounded-xl border border-signal/60 bg-signal-tint px-4 py-3 text-sm text-ink">
              {scenState.error}
            </div>
          )}

          <div className="overflow-hidden rounded-xl border border-hairline-strong bg-surface-card">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-hairline-strong bg-surface-deep font-mono text-[11px] uppercase tracking-[0.05em] text-mute">
                  <tr>
                    <th className="px-4 py-3">Сценарий</th>
                    <th className="px-4 py-3">Модуль</th>
                    <th className="px-4 py-3">Источник</th>
                    <th className="px-4 py-3">Статус</th>
                    <th className="px-4 py-3 text-right">Модерация и действия</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-hairline">
                  {scenState.loading && (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center font-mono text-xs text-mute">
                        Загрузка…
                      </td>
                    </tr>
                  )}
                  {!scenState.loading &&
                    scenState.items.map((sc) => (
                      <tr key={sc.id} className="hover:bg-surface-elevated">
                        <td className="px-4 py-3">
                          <p className="font-medium text-ink">{sc.content?.ru?.title || sc.content?.en?.title || sc.id}</p>
                          <p className="font-mono text-xs text-ash">{sc.id}</p>
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-charcoal">{sc.simulation_id}</td>
                        <td className="px-4 py-3">
                          <Badge variant={sc.source === 'ai_generated' ? 'info' : 'neutral'}>{sc.source}</Badge>
                        </td>
                        <td className="px-4 py-3">
                          <Badge
                            variant={
                              sc.status === 'published' ? 'success' : sc.status === 'draft' ? 'info' : 'neutral'
                            }
                          >
                            {sc.status}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex flex-wrap justify-end gap-1.5">
                            {sc.status !== 'published' && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleQuickModerate(sc, 'published')}
                                className="rounded-lg border border-safe/50 bg-safe-tint px-2.5 py-1 font-mono text-[11px] uppercase text-safe hover:bg-safe/25"
                              >
                                Опубл.
                              </button>
                            )}
                            {sc.status === 'published' && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleQuickModerate(sc, 'archived')}
                                className="rounded-lg border border-hairline-strong px-2.5 py-1 font-mono text-[11px] uppercase text-mute hover:text-ink"
                              >
                                Архив
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                setScenModal({
                                  mode: 'edit',
                                  id: sc.id,
                                  simulation_id: sc.simulation_id,
                                  source: sc.source,
                                  status: sc.status,
                                  sort_order: sc.sort_order,
                                  contentJson: JSON.stringify(sc.content, null, 2),
                                })
                              }
                              className="rounded-lg border border-hairline-strong px-2.5 py-1 font-mono text-[11px] uppercase text-charcoal hover:border-mute hover:text-ink"
                            >
                              Ред.
                            </button>
                            {canDelete && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleDeleteScenario(sc.id)}
                                className="rounded-lg border border-signal/50 bg-signal-tint px-2.5 py-1 font-mono text-[11px] uppercase text-signal hover:bg-signal/25"
                              >
                                Удалить
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'simulations' && (
        <div className="overflow-hidden rounded-xl border border-hairline-strong bg-surface-card">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-hairline-strong bg-surface-deep font-mono text-[11px] uppercase tracking-[0.05em] text-mute">
                <tr>
                  <th className="px-4 py-3">ID симуляции</th>
                  <th className="px-4 py-3">Иконка</th>
                  <th className="px-4 py-3">Порядок</th>
                  <th className="px-4 py-3">Сценарии</th>
                  <th className="px-4 py-3">Статус</th>
                  <th className="px-4 py-3 text-right">Действия</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline">
                {simState.items.map((sim) => (
                  <tr key={sim.id} className="hover:bg-surface-elevated">
                    <td className="px-4 py-3 font-mono text-xs text-ink">{sim.id}</td>
                    <td className="px-4 py-3 font-mono text-xs text-mute">{sim.icon}</td>
                    <td className="px-4 py-3 font-mono text-xs text-charcoal">{sim.sort_order}</td>
                    <td className="px-4 py-3 font-mono text-xs text-charcoal">
                      {sim.scenarios.published} опубл. / {sim.scenarios.draft} черн. / {sim.scenarios.total} всего
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant={sim.enabled ? 'success' : 'neutral'}>{sim.enabled ? 'Включена' : 'Выкл'}</Badge>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setSimModal({
                              mode: 'edit',
                              id: sim.id,
                              icon: sim.icon,
                              enabled: sim.enabled,
                              sort_order: sim.sort_order,
                            })
                          }
                          className="rounded-lg border border-hairline-strong px-2.5 py-1 font-mono text-[11px] uppercase text-charcoal hover:text-ink"
                        >
                          Ред.
                        </button>
                        {canDelete && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleDeleteSimulation(sim.id)}
                            className="rounded-lg border border-signal/50 bg-signal-tint px-2.5 py-1 font-mono text-[11px] uppercase text-signal hover:bg-signal/25"
                          >
                            Удалить
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Scenario create/edit modal */}
      {scenModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs" role="dialog" aria-modal="true">
          <form
            onSubmit={handleSaveScenario}
            className="max-h-[90vh] w-full max-w-2xl space-y-4 overflow-y-auto rounded-2xl border border-hairline-strong bg-surface-card p-6"
          >
            <h2 className="font-display text-2xl font-normal text-ink">
              {scenModal.mode === 'create' ? 'Новый сценарий' : `Редактирование: ${scenModal.id}`}
            </h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block font-mono text-xs uppercase text-mute">ID сценария</label>
                <input
                  required
                  disabled={scenModal.mode === 'edit'}
                  value={scenModal.id}
                  onChange={(e) => setScenModal((m) => ({ ...m, id: e.target.value }))}
                  placeholder="phishing-custom-01"
                  className="mt-1 h-10 w-full rounded-lg border border-hairline-strong bg-surface-deep px-3 font-mono text-xs text-ink disabled:opacity-50"
                />
              </div>
              <div>
                <label className="block font-mono text-xs uppercase text-mute">Модуль (simulation_id)</label>
                <select
                  value={scenModal.simulation_id}
                  onChange={(e) => setScenModal((m) => ({ ...m, simulation_id: e.target.value }))}
                  className="mt-1 h-10 w-full rounded-lg border border-hairline-strong bg-surface-deep px-3 text-sm text-ink"
                >
                  {simState.items.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.id}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-mono text-xs uppercase text-mute">Статус</label>
                <select
                  value={scenModal.status}
                  onChange={(e) => setScenModal((m) => ({ ...m, status: e.target.value }))}
                  className="mt-1 h-10 w-full rounded-lg border border-hairline-strong bg-surface-deep px-3 text-sm text-ink"
                >
                  <option value="draft">draft</option>
                  <option value="published">published</option>
                  <option value="archived">archived</option>
                </select>
              </div>
              <div>
                <label className="block font-mono text-xs uppercase text-mute">Порядок (sort_order)</label>
                <input
                  type="number"
                  min={0}
                  max={1000}
                  value={scenModal.sort_order}
                  onChange={(e) => setScenModal((m) => ({ ...m, sort_order: e.target.value }))}
                  className="mt-1 h-10 w-full rounded-lg border border-hairline-strong bg-surface-deep px-3 font-mono text-xs text-ink"
                />
              </div>
            </div>
            <div>
              <label className="block font-mono text-xs uppercase text-mute">
                Контент JSON (ключи en, опционально kk и ru; валидируется ScenarioSchema)
              </label>
              <textarea
                required
                rows={12}
                value={scenModal.contentJson}
                onChange={(e) => setScenModal((m) => ({ ...m, contentJson: e.target.value }))}
                className="mt-1 w-full rounded-lg border border-hairline-strong bg-surface-deep p-3 font-mono text-xs text-ink focus:border-ink focus:outline-none"
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" className="h-10 px-4 text-sm" onClick={() => setScenModal(null)}>
                Отмена
              </Button>
              <Button type="submit" disabled={busy} className="h-10 px-4 text-sm">
                Сохранить
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* Simulation create/edit modal */}
      {simModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs" role="dialog" aria-modal="true">
          <form
            onSubmit={handleSaveSimulation}
            className="w-full max-w-md space-y-4 rounded-2xl border border-hairline-strong bg-surface-card p-6"
          >
            <h2 className="font-display text-2xl font-normal text-ink">
              {simModal.mode === 'create' ? 'Новая симуляция' : `Редактирование: ${simModal.id}`}
            </h2>
            <div className="space-y-3">
              <div>
                <label className="block font-mono text-xs uppercase text-mute">Slug ID</label>
                <input
                  required
                  disabled={simModal.mode === 'edit'}
                  value={simModal.id}
                  onChange={(e) => setSimModal((m) => ({ ...m, id: e.target.value }))}
                  placeholder="deepfakes"
                  className="mt-1 h-10 w-full rounded-lg border border-hairline-strong bg-surface-deep px-3 font-mono text-xs text-ink disabled:opacity-50"
                />
              </div>
              <div>
                <label className="block font-mono text-xs uppercase text-mute">Иконка</label>
                <input
                  required
                  value={simModal.icon}
                  onChange={(e) => setSimModal((m) => ({ ...m, icon: e.target.value }))}
                  className="mt-1 h-10 w-full rounded-lg border border-hairline-strong bg-surface-deep px-3 font-mono text-xs text-ink"
                />
              </div>
              <div className="flex items-center justify-between gap-4">
                <div className="flex-1">
                  <label className="block font-mono text-xs uppercase text-mute">Порядок</label>
                  <input
                    type="number"
                    min={0}
                    max={1000}
                    value={simModal.sort_order}
                    onChange={(e) => setSimModal((m) => ({ ...m, sort_order: e.target.value }))}
                    className="mt-1 h-10 w-full rounded-lg border border-hairline-strong bg-surface-deep px-3 font-mono text-xs text-ink"
                  />
                </div>
                <label className="mt-5 inline-flex items-center gap-2 text-sm text-ink">
                  <input
                    type="checkbox"
                    checked={Boolean(simModal.enabled)}
                    onChange={(e) => setSimModal((m) => ({ ...m, enabled: e.target.checked }))}
                  />
                  Включена
                </label>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="secondary" className="h-10 px-4 text-sm" onClick={() => setSimModal(null)}>
                Отмена
              </Button>
              <Button type="submit" disabled={busy} className="h-10 px-4 text-sm">
                Сохранить
              </Button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
