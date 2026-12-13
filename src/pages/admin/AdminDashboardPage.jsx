import { useCallback, useEffect, useState } from 'react'
import Icon from '../../components/Icon.jsx'
import Button from '../../components/ui/Button.jsx'
import { useLocale } from '../../context/LocaleContext.jsx'
import { adminApi } from '../../lib/adminApi.js'
import {
  AiCallsBento,
  FunnelChartCard,
  MissedSignsChartCard,
  ScannerBento,
  ScenarioErrorsCard,
  ScoresByTypeChartCard,
  SegmentedKpiCard,
  SkillRetentionBento,
} from './components/AdminCharts.jsx'

const DEFAULT_FILTERS = {
  period: '30d',
  from: '',
  to: '',
  locale: 'all',
  simulationId: 'all',
}

function hasAnyVisibleData(data) {
  if (!data) return false
  const anyFunnel = (data.funnel?.stages ?? []).some((s) => !s.suppressed)
  const anyScores = (data.scores?.byType ?? []).some((s) => !s.suppressed)
  const anyErrors = (data.scenarioErrors?.topFailed ?? []).some((s) => !s.suppressed)
  const anySigns = (data.missedSigns?.signs ?? []).some((s) => !s.suppressed)
  const anyAi =
    (data.aiCalls?.byPersona ?? []).some((s) => !s.suppressed) ||
    (data.aiCalls?.bySurrenderTurn ?? []).some((s) => !s.suppressed)
  const anyScanner = (data.scanner?.riskDistribution ?? []).some((s) => !s.suppressed)
  const anySkill = (data.skillRetention?.skillByAttempt ?? []).some((s) => !s.suppressed)
  return anyFunnel || anyScores || anyErrors || anySigns || anyAi || anyScanner || anySkill
}

export default function AdminDashboardPage({ onApiError }) {
  const { t } = useLocale()
  const [activeTab, setActiveTab] = useState('overview') // 'overview' | 'errors' | 'ai_calls' | 'scanner'
  const [filters, setFilters] = useState(DEFAULT_FILTERS)
  const [reloadTick, setReloadTick] = useState(0)
  const [state, setState] = useState({ loading: true, payload: null, error: '' })
  const [exportingCsv, setExportingCsv] = useState(false)
  const [exportNotice, setExportNotice] = useState('')

  const queryParams = useCallback(() => {
    const params = {
      period: filters.period,
      locale: filters.locale,
      simulationId: filters.simulationId,
    }
    if (filters.period === 'custom' && filters.from && filters.to) {
      params.from = new Date(filters.from).toISOString()
      params.to = new Date(`${filters.to}T23:59:59.999Z`).toISOString()
    }
    return params
  }, [filters])

  useEffect(() => {
    if (filters.period === 'custom' && (!filters.from || !filters.to)) return undefined
    let active = true

    adminApi
      .getStatsOverview(queryParams())
      .then((res) => {
        if (active) setState({ loading: false, payload: res, error: '' })
      })
      .catch((err) => {
        if (active) {
          onApiError(err)
          setState((prev) => ({ ...prev, loading: false, error: err?.message || 'Ошибка загрузки аналитики' }))
        }
      })

    return () => {
      active = false
    }
  }, [filters, queryParams, reloadTick, onApiError])

  const periodLabels = {
    '7d': t('adminDashboard.period7d'),
    '30d': t('adminDashboard.period30d'),
    '90d': t('adminDashboard.period90d'),
    all: t('adminDashboard.periodAll'),
    custom: filters.from && filters.to ? `${filters.from}..${filters.to}` : t('adminDashboard.periodCustom'),
  }
  const activePeriodLabel = periodLabels[filters.period] || filters.period

  async function handleExportCsv() {
    setExportingCsv(true)
    setExportNotice('')
    try {
      const sectionMap = {
        overview: 'all',
        errors: 'scenario_errors',
        ai_calls: 'ai_calls',
        scanner: 'scanner',
      }
      await adminApi.downloadStatsCsv({
        ...queryParams(),
        section: sectionMap[activeTab] || 'all',
      })
    } catch (err) {
      if (!onApiError(err)) setExportNotice(err?.message || 'Ошибка экспорта CSV')
    } finally {
      setExportingCsv(false)
    }
  }

  async function handleAuthorizePng(section, chartId) {
    setExportNotice('')
    try {
      await adminApi.authorizePngExport({
        format: 'png',
        section,
        chartId,
        ...queryParams(),
      })
    } catch (err) {
      if (!onApiError(err)) setExportNotice(err?.message || 'Ошибка экспорта PNG')
      throw err
    }
  }

  const stats = state.payload?.data ?? null
  const isCompletelyEmpty = !state.loading && !state.error && stats && !hasAnyVisibleData(stats)

  // KPI derived values (respecting k >= 5 and Rule #3: never expose totals alongside suppressed slices)
  const funnelStages = stats?.funnel?.stages ?? []
  const regStage = funnelStages.find((s) => s.stage === 'registered')
  const allStage = funnelStages.find((s) => s.stage === 'completed_all')
  const f5 = stats?.skillRetention?.firstVsFifth
  const d7 = stats?.skillRetention?.retention?.d7

  const tabs = [
    { id: 'overview', label: t('adminDashboard.tabOverview') },
    { id: 'errors', label: t('adminDashboard.tabErrors') },
    { id: 'ai_calls', label: t('adminDashboard.tabAiCalls') },
    { id: 'scanner', label: t('adminDashboard.tabScanner') },
  ]

  return (
    <div className="space-y-6">
      {/* Header row */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-xs uppercase tracking-[0.06em] text-mute">{t('adminDashboard.eyebrow')}</p>
          <h1 className="mt-2 font-display text-4xl font-normal leading-none text-ink">{t('adminDashboard.title')}</h1>
          <p className="mt-2 max-w-2xl text-sm text-charcoal">{t('adminDashboard.subtitle')}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {state.payload && (
            <span className="rounded-full border border-hairline-strong bg-surface-card px-3 py-1 font-mono text-[11px] text-mute">
              {state.payload.cached ? t('adminDashboard.cacheHit') : t('adminDashboard.liveRpc')} · k ≥ {state.payload.minK}
            </span>
          )}
          <Button
            type="button"
            variant="secondary"
            disabled={state.loading}
            onClick={() => setReloadTick((n) => n + 1)}
            className="h-9 px-3 text-xs"
          >
            <Icon name="refresh" className="size-3.5" />
            {t('adminDashboard.refresh')}
          </Button>
          <Button
            type="button"
            variant="primary"
            disabled={exportingCsv || state.loading}
            onClick={handleExportCsv}
            className="h-9 px-3.5 text-xs"
          >
            <Icon name="download" className="size-3.5" />
            {exportingCsv ? t('adminDashboard.exporting') : t('adminDashboard.exportCsv')}
          </Button>
        </div>
      </div>

      {/* Horizontal underline tabs (Reference 1) */}
      <div className="flex flex-wrap gap-6 border-b border-hairline-strong">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`relative pb-3 text-sm font-medium transition-colors ${
              activeTab === tab.id ? 'text-ink' : 'text-mute hover:text-ink'
            }`}
          >
            {tab.label}
            {activeTab === tab.id && <span className="absolute right-0 bottom-0 left-0 h-0.5 bg-ink" />}
          </button>
        ))}
      </div>

      {/* Unified Filter Bar (Reference 1) */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-hairline-strong bg-surface-card p-3.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {['7d', '30d', '90d', 'all', 'custom'].map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setFilters((prev) => ({ ...prev, period: p }))}
              className={`h-8 rounded-lg px-3 font-mono text-xs transition-colors ${
                filters.period === p
                  ? 'bg-white/[0.14] font-medium text-ink'
                  : 'text-mute hover:bg-white/[0.06] hover:text-ink'
              }`}
            >
              {periodLabels[p]}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {filters.period === 'custom' && (
            <>
              <input
                type="date"
                value={filters.from}
                onChange={(e) => setFilters((p) => ({ ...p, from: e.target.value }))}
                aria-label="Дата начала"
                className="h-8 rounded-lg border border-hairline-strong bg-surface-deep px-2.5 font-mono text-xs text-ink"
              />
              <input
                type="date"
                value={filters.to}
                onChange={(e) => setFilters((p) => ({ ...p, to: e.target.value }))}
                aria-label="Дата окончания"
                className="h-8 rounded-lg border border-hairline-strong bg-surface-deep px-2.5 font-mono text-xs text-ink"
              />
            </>
          )}

          <select
            value={filters.locale}
            onChange={(e) => setFilters((p) => ({ ...p, locale: e.target.value }))}
            aria-label="Язык"
            className="h-8 rounded-lg border border-hairline-strong bg-surface-deep px-2.5 text-xs text-ink"
          >
            <option value="all">{t('adminDashboard.localeAll')}</option>
            <option value="kk">KK</option>
            <option value="ru">RU</option>
            <option value="en">EN</option>
          </select>

          <select
            value={filters.simulationId}
            onChange={(e) => setFilters((p) => ({ ...p, simulationId: e.target.value }))}
            aria-label="Тип сценария"
            className="h-8 rounded-lg border border-hairline-strong bg-surface-deep px-2.5 text-xs text-ink"
          >
            <option value="all">{t('adminDashboard.simAll')}</option>
            <option value="phishing">{t('adminDashboard.typePhishing')}</option>
            <option value="fake-website">{t('adminDashboard.typeFakeWebsite')}</option>
            <option value="scam-call">{t('adminDashboard.typeScamCall')}</option>
          </select>
        </div>
      </div>

      {exportNotice && (
        <div className="rounded-xl border border-signal/60 bg-signal-tint px-4 py-3 text-sm text-ink" role="alert">
          {exportNotice}
        </div>
      )}

      {state.error && (
        <div className="rounded-xl border border-signal/60 bg-signal-tint px-4 py-3 text-sm text-ink" role="alert">
          {state.error}
        </div>
      )}

      {state.loading && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-36 animate-pulse rounded-2xl border border-hairline bg-surface-card" />
          ))}
        </div>
      )}

      {/* Rule #5: Empty state when NO data exists across all charts */}
      {isCompletelyEmpty && (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-hairline-strong bg-surface-card px-6 py-14 text-center">
          <span className="flex size-12 items-center justify-center rounded-2xl border border-hairline-strong bg-surface-elevated text-mute">
            <Icon name="barChart" className="size-6" />
          </span>
          <h2 className="mt-4 font-display text-2xl font-normal text-ink">{t('adminDashboard.emptyTitle')}</h2>
          <p className="mt-2 max-w-md text-sm text-charcoal">{t('adminDashboard.emptyBody')}</p>
          <Button
            type="button"
            variant="secondary"
            className="mt-5 h-10 px-4 text-sm"
            onClick={() => setFilters(DEFAULT_FILTERS)}
          >
            {t('adminDashboard.resetFilters')}
          </Button>
        </div>
      )}

      {/* KPI Bento Strip + Active Tab Visualizations */}
      {!state.loading && stats && !isCompletelyEmpty && (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <SegmentedKpiCard
              label={t('adminDashboard.kpiRegistered')}
              valueText={regStage?.n ?? '—'}
              fillRatio={regStage?.suppressed ? 0 : 1}
              barTone="ink"
              periodLabel={activePeriodLabel}
              sampleBadge={!regStage?.suppressed ? `n = ${regStage?.n}` : null}
              suppressed={Boolean(regStage?.suppressed)}
            />

            <SegmentedKpiCard
              label={t('adminDashboard.kpiCompletedAll')}
              valueText={allStage?.rate !== null && allStage?.rate !== undefined ? `${allStage.rate}%` : '—'}
              deltaText={!allStage?.suppressed && allStage?.n ? `n = ${allStage.n}` : null}
              deltaTone="safe"
              fillRatio={allStage?.suppressed ? 0 : Number(allStage?.rate ?? 0) / 100}
              barTone="safe"
              periodLabel={activePeriodLabel}
              suppressed={Boolean(allStage?.suppressed)}
            />

            <SegmentedKpiCard
              label={t('adminDashboard.kpiFirstVsFifth')}
              valueText={f5?.delta !== null && f5?.delta !== undefined ? `${f5.delta >= 0 ? '+' : ''}${f5.delta}` : '—'}
              deltaText={!f5?.suppressed ? `${f5?.firstAvg} → ${f5?.fifthAvg}` : null}
              deltaTone={(f5?.delta ?? 0) >= 0 ? 'safe' : 'signal'}
              fillRatio={f5?.suppressed ? 0 : Math.min(1, Math.max(0, Number(f5?.fifthAvg ?? 0) / 30))}
              barTone={(f5?.delta ?? 0) >= 0 ? 'safe' : 'signal'}
              periodLabel={activePeriodLabel}
              sampleBadge={!f5?.suppressed ? `n = ${f5?.uniqueUsers}` : null}
              suppressed={Boolean(f5?.suppressed)}
            />

            <SegmentedKpiCard
              label={t('adminDashboard.kpiRetentionD7')}
              valueText={d7?.rate !== null && d7?.rate !== undefined ? `${d7.rate}%` : '—'}
              deltaText={!d7?.suppressed ? `n = ${d7?.cohortSize}` : null}
              deltaTone="neutral"
              fillRatio={d7?.suppressed ? 0 : Number(d7?.rate ?? 0) / 100}
              barTone="safe"
              periodLabel={activePeriodLabel}
              suppressed={Boolean(d7?.suppressed)}
            />
          </div>

          {activeTab === 'overview' && (
            <div className="space-y-6">
              <div className="grid gap-6 lg:grid-cols-2">
                <FunnelChartCard
                  funnel={stats.funnel}
                  periodLabel={activePeriodLabel}
                  onExportPng={handleAuthorizePng}
                />
                <ScoresByTypeChartCard
                  scores={stats.scores}
                  periodLabel={activePeriodLabel}
                  onExportPng={handleAuthorizePng}
                />
              </div>
              <SkillRetentionBento
                skillRetention={stats.skillRetention}
                periodLabel={activePeriodLabel}
                onExportPng={handleAuthorizePng}
              />
            </div>
          )}

          {activeTab === 'errors' && (
            <div className="grid gap-6 lg:grid-cols-2">
              <ScenarioErrorsCard scenarioErrors={stats.scenarioErrors} periodLabel={activePeriodLabel} />
              <MissedSignsChartCard
                missedSigns={stats.missedSigns}
                periodLabel={activePeriodLabel}
                onExportPng={handleAuthorizePng}
              />
            </div>
          )}

          {activeTab === 'ai_calls' && (
            <AiCallsBento
              aiCalls={stats.aiCalls}
              periodLabel={activePeriodLabel}
              onExportPng={handleAuthorizePng}
            />
          )}

          {activeTab === 'scanner' && (
            <ScannerBento
              scanner={stats.scanner}
              periodLabel={activePeriodLabel}
              onExportPng={handleAuthorizePng}
            />
          )}
        </div>
      )}
    </div>
  )
}
