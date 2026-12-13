import { useRef, useState } from 'react'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import Icon from '../../../components/Icon.jsx'
import { useLocale } from '../../../context/LocaleContext.jsx'
import { exportChartContainerToPng } from '../../../lib/exportUtils.js'

export const CHART_COLORS = {
  ink: '#fcfdff',
  safe: '#5bb98c',
  signal: '#e5636a',
  mute: '#a1a4a5',
  ash: '#888e90',
  slate: '#303438',
  grid: 'rgba(255, 255, 255, 0.06)',
}

const PIE_PALETTE = ['#e5636a', '#fcfdff', '#5bb98c', '#a1a4a5', '#6e7681']

function ObsidianTooltip({ active, payload, label, valueSuffix = '' }) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-xl border border-white/[0.16] bg-[#101012] px-3.5 py-2.5 text-xs text-ink shadow-xl">
      {label !== undefined && label !== null && (
        <p className="mb-1.5 font-mono text-[11px] uppercase tracking-[0.04em] text-mute">{label}</p>
      )}
      <div className="space-y-1">
        {payload.map((entry, idx) => (
          <div key={`${entry.name}-${idx}`} className="flex items-center justify-between gap-4">
            <span className="inline-flex items-center gap-1.5 text-charcoal">
              <span
                className="size-2 rounded-full"
                style={{ backgroundColor: entry.color || CHART_COLORS.ink }}
              />
              {entry.name}
            </span>
            <span className="font-mono font-medium text-ink">
              {entry.value}
              {valueSuffix}
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}

/**
 * Editorial Bento KPI tile inspired by Reference 2, themed strictly in QORGAU DESIGN.md.
 * Renders a segmented barcode-tick bar and NEVER renders `0` when `suppressed === true`.
 */
export function SegmentedKpiCard({
  label,
  valueText,
  deltaText = null,
  deltaTone = 'neutral', // 'safe' | 'signal' | 'neutral'
  fillRatio = 0,
  barTone = 'safe', // 'safe' | 'ink' | 'signal'
  periodLabel,
  sampleBadge = null,
  suppressed = false,
}) {
  const { t } = useLocale()
  const totalTicks = 28
  const filledTicks = suppressed ? 0 : Math.max(0, Math.min(totalTicks, Math.round(fillRatio * totalTicks)))
  const barColor =
    barTone === 'signal' ? 'bg-signal' : barTone === 'ink' ? 'bg-ink' : 'bg-safe'

  return (
    <div className="flex flex-col justify-between rounded-2xl border border-hairline-strong bg-surface-card p-5">
      <div className="flex items-start justify-between gap-2">
        <p className="font-mono text-[11px] uppercase tracking-[0.06em] text-mute">{label}</p>
        <span className="font-mono text-[10px] uppercase tracking-[0.04em] text-ash">{periodLabel}</span>
      </div>

      <div className="mt-3">
        {suppressed ? (
          <p className="font-mono text-xs text-ash">{t('adminDashboard.insufficientData')}</p>
        ) : (
          <div className="flex flex-wrap items-baseline gap-2.5">
            <p className="font-display text-3xl font-normal leading-none tracking-[-0.02em] text-ink sm:text-4xl">
              {valueText}
            </p>
            {deltaText && (
              <span
                className={`rounded-full px-2 py-0.5 font-mono text-[11px] font-medium ${
                  deltaTone === 'safe'
                    ? 'bg-safe/20 text-[#7ee0af]'
                    : deltaTone === 'signal'
                      ? 'bg-signal/20 text-[#ff9399]'
                      : 'bg-white/[0.08] text-charcoal'
                }`}
              >
                {deltaText}
              </span>
            )}
          </div>
        )}
      </div>

      <div className="mt-4 space-y-2">
        <div className="flex items-center gap-[3px]" aria-hidden="true">
          {Array.from({ length: totalTicks }).map((_, idx) => (
            <span
              key={idx}
              className={`h-3.5 flex-1 rounded-[2px] ${
                idx < filledTicks ? barColor : 'bg-white/[0.07]'
              }`}
            />
          ))}
        </div>
        {sampleBadge && !suppressed && (
          <p className="font-mono text-[11px] text-ash">{sampleBadge}</p>
        )}
      </div>
    </div>
  )
}

/**
 * Shared Bento Chart Frame with mandatory Period + Sample-Size (n) header,
 * strict k >= 5 suppression notice (never omits notice or renders fake 0s),
 * complementary-suppression guard (never shows total alongside hidden slices),
 * and audited PNG export button.
 */
export function ChartCard({
  chartId,
  section,
  eyebrow,
  title,
  periodLabel,
  sampleSize = null,
  hasHiddenSlices = false,
  allSuppressed = false,
  onExportPng,
  children,
}) {
  const { t } = useLocale()
  const containerRef = useRef(null)
  const [exporting, setExporting] = useState(false)

  // Privacy Rule #3: NEVER display total n when any slice in this breakdown is suppressed.
  const canShowSampleN = !allSuppressed && !hasHiddenSlices && typeof sampleSize === 'number' && sampleSize >= 5

  async function handlePngClick() {
    if (!onExportPng || allSuppressed || exporting) return
    setExporting(true)
    try {
      await onExportPng(section, chartId)
      const subtitle = canShowSampleN
        ? `${periodLabel} · n = ${sampleSize}`
        : `${periodLabel} · k ≥ 5`
      await exportChartContainerToPng(containerRef.current, {
        filename: `qorgau-${chartId}.png`,
        title,
        subtitle,
      })
    } finally {
      setExporting(false)
    }
  }

  return (
    <section className="flex flex-col justify-between rounded-2xl border border-hairline-strong bg-surface-card p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-hairline pb-4">
        <div className="min-w-0">
          <p className="font-mono text-[11px] uppercase tracking-[0.06em] text-mute">{eyebrow}</p>
          <h2 className="mt-1 font-display text-2xl font-normal leading-tight text-ink">{title}</h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full border border-hairline-strong bg-surface-elevated px-2.5 py-0.5 font-mono text-[11px] text-charcoal">
            {periodLabel}
          </span>

          {canShowSampleN && (
            <span className="rounded-full bg-white/[0.08] px-2.5 py-0.5 font-mono text-[11px] text-ink">
              {t('adminDashboard.sampleLabel', { n: sampleSize })}
            </span>
          )}

          {!allSuppressed && hasHiddenSlices && (
            <span
              className="rounded-full border border-hairline-strong bg-surface-deep px-2.5 py-0.5 font-mono text-[10px] text-ash"
              title={t('adminDashboard.hiddenTotalNote')}
            >
              k ≥ 5
            </span>
          )}

          {onExportPng && !allSuppressed && (
            <button
              type="button"
              disabled={exporting}
              onClick={handlePngClick}
              className="inline-flex h-7 items-center gap-1 rounded-lg border border-hairline-strong bg-surface-elevated px-2.5 font-mono text-[10px] uppercase tracking-[0.04em] text-charcoal transition-colors hover:border-mute hover:text-ink disabled:opacity-50"
            >
              <Icon name="download" className="size-3" />
              {exporting ? '…' : t('adminDashboard.exportPng')}
            </button>
          )}
        </div>
      </div>

      <div ref={containerRef} className="mt-5 flex-1">
        {allSuppressed ? (
          <div className="flex min-h-[210px] flex-col items-center justify-center rounded-xl border border-dashed border-stone/70 bg-surface-deep/60 px-4 py-8 text-center">
            <Icon name="lock" className="size-5 text-mute" />
            <p className="mt-2.5 font-mono text-xs uppercase tracking-[0.05em] text-charcoal">
              {t('adminDashboard.insufficientData')}
            </p>
          </div>
        ) : (
          children
        )}
      </div>

      {!allSuppressed && hasHiddenSlices && (
        <p className="mt-4 border-t border-hairline pt-3 font-mono text-[11px] text-ash">
          {t('adminDashboard.hiddenTotalNote')}
        </p>
      )}
    </section>
  )
}

export function FunnelChartCard({ funnel, periodLabel, onExportPng }) {
  const { t } = useLocale()
  const stages = funnel?.stages ?? []
  const labelMap = {
    registered: t('adminDashboard.stageRegistered'),
    first_simulation: t('adminDashboard.stageFirstSim'),
    completed_3_plus: t('adminDashboard.stageThreePlus'),
    completed_all: t('adminDashboard.stageCompletedAll'),
  }

  const visible = stages.filter((s) => !s.suppressed)
  const hidden = stages.filter((s) => s.suppressed)
  const allSuppressed = visible.length === 0

  const chartData = visible.map((s) => ({
    name: labelMap[s.stage] || s.stage,
    rate: Number(s.rate ?? 0),
    n: s.n,
  }))

  return (
    <ChartCard
      chartId="funnel"
      section="funnel"
      eyebrow={t('adminDashboard.funnelEyebrow')}
      title={t('adminDashboard.funnelTitle')}
      periodLabel={periodLabel}
      sampleSize={funnel?.sampleSize}
      hasHiddenSlices={hidden.length > 0}
      allSuppressed={allSuppressed}
      onExportPng={onExportPng}
    >
      <div className="h-[240px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={chartData} layout="vertical" margin={{ top: 4, right: 20, left: 8, bottom: 4 }}>
            <CartesianGrid stroke={CHART_COLORS.grid} horizontal={false} />
            <XAxis type="number" domain={[0, 100]} unit="%" stroke={CHART_COLORS.ash} fontSize={11} fontFamily="IBM Plex Mono" />
            <YAxis type="category" dataKey="name" width={126} stroke={CHART_COLORS.mute} fontSize={11} />
            <Tooltip content={<ObsidianTooltip valueSuffix="%" />} cursor={{ fill: 'rgba(255,255,255,0.04)' }} />
            <Bar dataKey="rate" name="%" radius={[0, 8, 8, 0]} maxBarSize={26}>
              {chartData.map((entry, idx) => (
                <Cell key={entry.name} fill={idx === chartData.length - 1 ? CHART_COLORS.safe : CHART_COLORS.ink} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>

      {hidden.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {hidden.map((s) => (
            <span key={s.stage} className="rounded-lg border border-hairline bg-surface-deep px-2.5 py-1 font-mono text-[11px] text-ash">
              {labelMap[s.stage] || s.stage}: {t('adminDashboard.insufficientData')}
            </span>
          ))}
        </div>
      )}
    </ChartCard>
  )
}

export function ScoresByTypeChartCard({ scores, periodLabel, onExportPng }) {
  const { t } = useLocale()
  const rows = scores?.byType ?? []
  const labelMap = {
    phishing: t('adminDashboard.typePhishing'),
    'fake-website': t('adminDashboard.typeFakeWebsite'),
    'scam-call': t('adminDashboard.typeScamCall'),
    'ai-call': t('adminDashboard.typeAiCall'),
  }

  const visible = rows.filter((r) => !r.suppressed)
  const hidden = rows.filter((r) => r.suppressed)
  const allSuppressed = visible.length === 0

  const chartData = visible.map((r) => ({
    name: labelMap[r.type] || r.type,
    avg: Number(r.avgScore ?? 0),
    median: Number(r.medianScore ?? 0),
  }))

  return (
    <ChartCard
      chartId="scores-by-type"
      section="scores"
      eyebrow={t('adminDashboard.scoresEyebrow')}
      title={t('adminDashboard.scoresTitle')}
      periodLabel={periodLabel}
      sampleSize={scores?.sampleSize}
      hasHiddenSlices={Boolean(scores?.complementarySuppression) || hidden.length > 0}
      allSuppressed={allSuppressed}
      onExportPng={onExportPng}
    >
      <div className="h-[240px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={chartData} margin={{ top: 8, right: 12, left: -12, bottom: 4 }}>
            <CartesianGrid stroke={CHART_COLORS.grid} vertical={false} />
            <XAxis dataKey="name" stroke={CHART_COLORS.mute} fontSize={11} />
            <YAxis domain={[0, 30]} stroke={CHART_COLORS.ash} fontSize={11} fontFamily="IBM Plex Mono" />
            <Tooltip content={<ObsidianTooltip valueSuffix=" / 30" />} cursor={{ fill: 'rgba(255,255,255,0.04)' }} />
            <Bar dataKey="avg" name="Avg" fill={CHART_COLORS.safe} radius={[8, 8, 0, 0]} maxBarSize={36} />
            <Bar dataKey="median" name="Median" fill={CHART_COLORS.ink} radius={[8, 8, 0, 0]} maxBarSize={36} />
          </BarChart>
        </ResponsiveContainer>
      </div>

      {hidden.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {hidden.map((r) => (
            <span key={r.type} className="rounded-lg border border-hairline bg-surface-deep px-2.5 py-1 font-mono text-[11px] text-ash">
              {labelMap[r.type] || r.type}: {t('adminDashboard.insufficientData')}
            </span>
          ))}
        </div>
      )}
    </ChartCard>
  )
}

export function SkillRetentionBento({ skillRetention, periodLabel, onExportPng }) {
  const { t } = useLocale()
  const series = skillRetention?.skillByAttempt ?? []
  const visible = series.filter((s) => !s.suppressed)
  const hidden = series.filter((s) => s.suppressed)
  const allSuppressed = visible.length === 0

  const chartData = visible.map((s) => ({
    name: `#${s.label}`,
    avgScore: Number(s.avgScore ?? 0),
  }))

  const f5 = skillRetention?.firstVsFifth
  const d1 = skillRetention?.retention?.d1
  const d7 = skillRetention?.retention?.d7

  return (
    <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
      <ChartCard
        chartId="skill-dynamics"
        section="skill_retention"
        eyebrow={t('adminDashboard.skillEyebrow')}
        title={t('adminDashboard.skillTitle')}
        periodLabel={periodLabel}
        sampleSize={f5?.uniqueUsers}
        hasHiddenSlices={hidden.length > 0}
        allSuppressed={allSuppressed}
        onExportPng={onExportPng}
      >
        <div className="h-[230px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData} margin={{ top: 8, right: 16, left: -12, bottom: 4 }}>
              <defs>
                <linearGradient id="qorgauSkillGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={CHART_COLORS.safe} stopOpacity={0.35} />
                  <stop offset="95%" stopColor={CHART_COLORS.safe} stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke={CHART_COLORS.grid} vertical={false} />
              <XAxis dataKey="name" stroke={CHART_COLORS.mute} fontSize={11} fontFamily="IBM Plex Mono" />
              <YAxis domain={[0, 30]} stroke={CHART_COLORS.ash} fontSize={11} fontFamily="IBM Plex Mono" />
              <Tooltip content={<ObsidianTooltip valueSuffix=" / 30" />} />
              <Area
                type="monotone"
                dataKey="avgScore"
                name="Avg"
                stroke={CHART_COLORS.safe}
                strokeWidth={2}
                fill="url(#qorgauSkillGrad)"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </ChartCard>

      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-hairline-strong bg-surface-card p-5 sm:p-6">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.06em] text-mute">
            {t('adminDashboard.retentionEyebrow')}
          </p>
          <h2 className="mt-1 font-display text-2xl font-normal text-ink">{t('adminDashboard.retentionTitle')}</h2>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-xl border border-hairline bg-surface-deep p-4">
            <p className="font-mono text-[11px] uppercase text-mute">Retention D1</p>
            {d1?.suppressed ? (
              <p className="mt-2 font-mono text-xs text-ash">{t('adminDashboard.insufficientData')}</p>
            ) : (
              <>
                <p className="mt-2 font-display text-3xl text-ink">{d1?.rate}%</p>
                <p className="mt-1 font-mono text-[11px] text-ash">n = {d1?.cohortSize}</p>
              </>
            )}
          </div>

          <div className="rounded-xl border border-hairline bg-surface-deep p-4">
            <p className="font-mono text-[11px] uppercase text-mute">Retention D7</p>
            {d7?.suppressed ? (
              <p className="mt-2 font-mono text-xs text-ash">{t('adminDashboard.insufficientData')}</p>
            ) : (
              <>
                <p className="mt-2 font-display text-3xl text-safe">{d7?.rate}%</p>
                <p className="mt-1 font-mono text-[11px] text-ash">n = {d7?.cohortSize}</p>
              </>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-hairline bg-surface-deep p-4">
          <p className="font-mono text-[11px] uppercase text-mute">{t('adminDashboard.kpiFirstVsFifth')}</p>
          {f5?.suppressed ? (
            <p className="mt-2 font-mono text-xs text-ash">{t('adminDashboard.insufficientData')}</p>
          ) : (
            <div className="mt-2 flex flex-wrap items-baseline justify-between gap-2">
              <p className="font-display text-2xl text-ink">
                {f5?.firstAvg} → {f5?.fifthAvg} / 30
              </p>
              <span
                className={`rounded-full px-2.5 py-0.5 font-mono text-xs ${
                  (f5?.delta ?? 0) >= 0 ? 'bg-safe/20 text-[#7ee0af]' : 'bg-signal/20 text-[#ff9399]'
                }`}
              >
                {(f5?.delta ?? 0) >= 0 ? `+${f5?.delta}` : f5?.delta} · n = {f5?.uniqueUsers}
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export function ScenarioErrorsCard({ scenarioErrors, periodLabel }) {
  const { locale, t } = useLocale()
  const items = scenarioErrors?.topFailed ?? []
  const visible = items.filter((i) => !i.suppressed)
  const hidden = items.filter((i) => i.suppressed)

  return (
    <ChartCard
      chartId="top-failed-scenarios"
      section="scenario_errors"
      eyebrow={t('adminDashboard.errorsEyebrow')}
      title={t('adminDashboard.errorsTitle')}
      periodLabel={periodLabel}
      sampleSize={scenarioErrors?.sampleSize}
      hasHiddenSlices={hidden.length > 0}
      allSuppressed={visible.length === 0}
    >
      <ul className="space-y-3">
        {visible.map((sc) => {
          const title = sc.title?.[locale] || sc.title?.ru || sc.title?.en || sc.scenarioId
          const visibleOptions = (sc.options ?? []).filter((o) => !o.suppressed)
          return (
            <li key={sc.scenarioId} className="rounded-xl border border-hairline bg-surface-deep p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate font-medium text-ink">{title}</p>
                  <p className="font-mono text-[11px] text-ash">
                    {sc.simulationId} · n = {sc.uniqueUsers}
                  </p>
                </div>
                <span className="rounded-full bg-signal/20 px-2.5 py-0.5 font-mono text-xs font-medium text-[#ff9399]">
                  {sc.errorRate}%
                </span>
              </div>

              <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.07]">
                <div
                  className="h-full rounded-full bg-signal"
                  style={{ width: `${Math.min(100, Math.max(0, Number(sc.errorRate ?? 0)))}%` }}
                />
              </div>

              {visibleOptions.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {visibleOptions.map((opt) => (
                    <span
                      key={opt.optionIndex}
                      className={`rounded-lg border px-2 py-1 font-mono text-[11px] ${
                        opt.isCorrect
                          ? 'border-safe/40 bg-safe-tint text-[#7ee0af]'
                          : 'border-hairline bg-surface-card text-charcoal'
                      }`}
                    >
                      #{opt.optionIndex + 1} ({opt.share}%)
                    </span>
                  ))}
                </div>
              )}
            </li>
          )
        })}
      </ul>
    </ChartCard>
  )
}

export function MissedSignsChartCard({ missedSigns, periodLabel, onExportPng }) {
  const { t } = useLocale()
  const signs = missedSigns?.signs ?? []
  const labelMap = {
    domain: t('adminDashboard.signDomain'),
    https: t('adminDashboard.signHttps'),
    urgency: t('adminDashboard.signUrgency'),
    cvv: t('adminDashboard.signCvv'),
    typos: t('adminDashboard.signTypos'),
    prize: t('adminDashboard.signPrize'),
  }

  const visible = signs.filter((s) => !s.suppressed)
  const hidden = signs.filter((s) => s.suppressed)

  const chartData = visible.map((s) => ({
    name: labelMap[s.sign] || s.sign,
    missRate: Number(s.missRate ?? 0),
  }))

  return (
    <ChartCard
      chartId="missed-signs"
      section="missed_signs"
      eyebrow={t('adminDashboard.missedSignsEyebrow')}
      title={t('adminDashboard.missedSignsTitle')}
      periodLabel={periodLabel}
      sampleSize={missedSigns?.sampleSize}
      hasHiddenSlices={hidden.length > 0}
      allSuppressed={visible.length === 0}
      onExportPng={onExportPng}
    >
      <div className="h-[250px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={chartData} layout="vertical" margin={{ top: 4, right: 20, left: 8, bottom: 4 }}>
            <CartesianGrid stroke={CHART_COLORS.grid} horizontal={false} />
            <XAxis type="number" domain={[0, 100]} unit="%" stroke={CHART_COLORS.ash} fontSize={11} fontFamily="IBM Plex Mono" />
            <YAxis type="category" dataKey="name" width={140} stroke={CHART_COLORS.mute} fontSize={11} />
            <Tooltip content={<ObsidianTooltip valueSuffix="%" />} cursor={{ fill: 'rgba(255,255,255,0.04)' }} />
            <Bar dataKey="missRate" name="Miss %" fill={CHART_COLORS.signal} radius={[0, 8, 8, 0]} maxBarSize={24} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  )
}

export function AiCallsBento({ aiCalls, periodLabel, onExportPng }) {
  const { t } = useLocale()
  const personas = aiCalls?.byPersona ?? []
  const turns = aiCalls?.bySurrenderTurn ?? []
  const leaks = aiCalls?.byLeakType ?? []

  const visiblePersonas = personas.filter((p) => !p.suppressed)
  const visibleTurns = turns.filter((x) => !x.suppressed)
  const visibleLeaks = leaks.filter((l) => !l.suppressed)

  const leakLabels = {
    sms_code: t('adminDashboard.leakSms'),
    card_cvv: t('adminDashboard.leakCard'),
    iin: t('adminDashboard.leakIin'),
    safe_account_transfer: t('adminDashboard.leakTransfer'),
    other: t('adminDashboard.leakOther'),
  }

  const turnsUseShare = visibleTurns.some((x) => x.countsHidden)
  const leaksUseShare = visibleLeaks.some((l) => l.countsHidden)
  const aiFamilySuppressed = Boolean(aiCalls?.complementarySuppression)

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-2">
        <ChartCard
          chartId="ai-calls-personas"
          section="ai_calls"
          eyebrow={t('adminDashboard.aiPersonaEyebrow')}
          title={t('adminDashboard.aiPersonaTitle')}
          periodLabel={periodLabel}
          sampleSize={aiCalls?.sampleSize}
          hasHiddenSlices={aiFamilySuppressed || personas.some((p) => p.suppressed)}
          allSuppressed={visiblePersonas.length === 0}
          onExportPng={onExportPng}
        >
          <div className="h-[240px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={visiblePersonas.map((p) => ({ name: p.personaId, failRate: Number(p.failRate ?? 0) }))}
                margin={{ top: 8, right: 12, left: -12, bottom: 4 }}
              >
                <CartesianGrid stroke={CHART_COLORS.grid} vertical={false} />
                <XAxis dataKey="name" stroke={CHART_COLORS.mute} fontSize={11} />
                <YAxis domain={[0, 100]} unit="%" stroke={CHART_COLORS.ash} fontSize={11} fontFamily="IBM Plex Mono" />
                <Tooltip content={<ObsidianTooltip valueSuffix="%" />} cursor={{ fill: 'rgba(255,255,255,0.04)' }} />
                <Bar dataKey="failRate" name="Scammed %" fill={CHART_COLORS.signal} radius={[8, 8, 0, 0]} maxBarSize={38} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>

        <ChartCard
          chartId="ai-calls-turns"
          section="ai_calls"
          eyebrow={t('adminDashboard.aiTurnEyebrow')}
          title={t('adminDashboard.aiTurnTitle')}
          periodLabel={periodLabel}
          sampleSize={aiCalls?.sampleSize}
          hasHiddenSlices={aiFamilySuppressed || turns.some((x) => x.suppressed)}
          allSuppressed={visibleTurns.length === 0}
          onExportPng={onExportPng}
        >
          <div className="h-[240px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={visibleTurns.map((x) => ({
                  name: `T${x.turn}`,
                  val: Number(turnsUseShare ? (x.share ?? 0) : (x.n ?? 0)),
                }))}
                margin={{ top: 8, right: 12, left: -12, bottom: 4 }}
              >
                <CartesianGrid stroke={CHART_COLORS.grid} vertical={false} />
                <XAxis dataKey="name" stroke={CHART_COLORS.mute} fontSize={11} fontFamily="IBM Plex Mono" />
                <YAxis
                  allowDecimals={turnsUseShare}
                  unit={turnsUseShare ? '%' : ''}
                  stroke={CHART_COLORS.ash}
                  fontSize={11}
                  fontFamily="IBM Plex Mono"
                />
                <Tooltip
                  content={<ObsidianTooltip valueSuffix={turnsUseShare ? '%' : ''} />}
                  cursor={{ fill: 'rgba(255,255,255,0.04)' }}
                />
                <Bar dataKey="val" name={turnsUseShare ? 'Share' : 'Scammed'} fill={CHART_COLORS.ink} radius={[8, 8, 0, 0]} maxBarSize={36} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>
      </div>

      <ChartCard
        chartId="ai-calls-leaks"
        section="ai_calls"
        eyebrow={t('adminDashboard.aiLeakEyebrow')}
        title={t('adminDashboard.aiLeakTitle')}
        periodLabel={periodLabel}
        sampleSize={aiCalls?.sampleSize}
        hasHiddenSlices={aiFamilySuppressed || leaks.some((l) => l.suppressed)}
        allSuppressed={visibleLeaks.length === 0}
        onExportPng={onExportPng}
      >
        <div className="grid items-center gap-6 md:grid-cols-2">
          <div className="h-[220px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={visibleLeaks.map((l) => ({
                    name: leakLabels[l.leakType] || l.leakType,
                    value: Number(leaksUseShare ? (l.share ?? 0) : (l.n ?? 0)),
                  }))}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={55}
                  outerRadius={88}
                  paddingAngle={3}
                >
                  {visibleLeaks.map((l, idx) => (
                    <Cell key={l.leakType} fill={PIE_PALETTE[idx % PIE_PALETTE.length]} />
                  ))}
                </Pie>
                <Tooltip content={<ObsidianTooltip valueSuffix={leaksUseShare ? '%' : ''} />} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <ul className="space-y-2.5 text-sm">
            {visibleLeaks.map((l, idx) => (
              <li key={l.leakType} className="flex items-center justify-between rounded-lg border border-hairline bg-surface-deep px-3.5 py-2.5">
                <span className="inline-flex items-center gap-2 text-charcoal">
                  <span className="size-2.5 rounded-full" style={{ backgroundColor: PIE_PALETTE[idx % PIE_PALETTE.length] }} />
                  {leakLabels[l.leakType] || l.leakType}
                </span>
                <span className="font-mono text-xs text-ink">
                  {leaksUseShare ? `${l.share}%` : `n = ${l.n}`}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </ChartCard>
    </div>
  )
}

export function ScannerBento({ scanner, periodLabel, onExportPng }) {
  const { t } = useLocale()
  const dist = scanner?.riskDistribution ?? []
  const verdicts = scanner?.byVerdict ?? []
  const threats = scanner?.topThreatTypes ?? []

  const visibleDist = dist.filter((b) => !b.suppressed)
  const visibleVerdicts = verdicts.filter((v) => !v.suppressed)
  const visibleThreats = threats.filter((x) => !x.suppressed)

  const verdictColors = {
    safe: CHART_COLORS.safe,
    suspicious: CHART_COLORS.ink,
    scam: CHART_COLORS.signal,
  }

  const distUseShare = visibleDist.some((b) => b.countsHidden)
  const verdictsUseShare = visibleVerdicts.some((v) => v.countsHidden)
  const threatsUseShare = visibleThreats.some((x) => x.countsHidden)
  const scannerFamilySuppressed = Boolean(scanner?.complementarySuppression)

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <ChartCard
          chartId="scanner-risk-dist"
          section="scanner"
          eyebrow={t('adminDashboard.scannerDistEyebrow')}
          title={t('adminDashboard.scannerDistTitle')}
          periodLabel={periodLabel}
          sampleSize={scanner?.sampleSize}
          hasHiddenSlices={scannerFamilySuppressed || dist.some((b) => b.suppressed)}
          allSuppressed={visibleDist.length === 0}
          onExportPng={onExportPng}
        >
          <div className="h-[240px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={visibleDist.map((b) => ({
                  name: b.bucket,
                  val: Number(distUseShare ? (b.share ?? 0) : (b.n ?? 0)),
                }))}
                margin={{ top: 8, right: 12, left: -12, bottom: 4 }}
              >
                <CartesianGrid stroke={CHART_COLORS.grid} vertical={false} />
                <XAxis dataKey="name" stroke={CHART_COLORS.mute} fontSize={11} fontFamily="IBM Plex Mono" />
                <YAxis
                  allowDecimals={distUseShare}
                  unit={distUseShare ? '%' : ''}
                  stroke={CHART_COLORS.ash}
                  fontSize={11}
                  fontFamily="IBM Plex Mono"
                />
                <Tooltip
                  content={<ObsidianTooltip valueSuffix={distUseShare ? '%' : ''} />}
                  cursor={{ fill: 'rgba(255,255,255,0.04)' }}
                />
                <Bar dataKey="val" name={distUseShare ? 'Share' : 'Checks'} radius={[8, 8, 0, 0]} maxBarSize={42}>
                  {visibleDist.map((b) => (
                    <Cell
                      key={b.bucket}
                      fill={
                        b.bucket === '81-100' || b.bucket === '61-80'
                          ? CHART_COLORS.signal
                          : b.bucket === '0-20' || b.bucket === '21-40'
                            ? CHART_COLORS.safe
                            : CHART_COLORS.ink
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>

        <ChartCard
          chartId="scanner-verdicts"
          section="scanner"
          eyebrow="VERDICTS"
          title={t('adminDashboard.scannerVerdictTitle')}
          periodLabel={periodLabel}
          sampleSize={scanner?.sampleSize}
          hasHiddenSlices={scannerFamilySuppressed || verdicts.some((v) => v.suppressed)}
          allSuppressed={visibleVerdicts.length === 0}
          onExportPng={onExportPng}
        >
          <div className="h-[240px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={visibleVerdicts.map((v) => ({
                    name: v.verdict,
                    value: Number(verdictsUseShare ? (v.share ?? 0) : (v.n ?? 0)),
                  }))}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={56}
                  outerRadius={86}
                  paddingAngle={3}
                >
                  {visibleVerdicts.map((v) => (
                    <Cell key={v.verdict} fill={verdictColors[v.verdict] || CHART_COLORS.mute} />
                  ))}
                </Pie>
                <Tooltip content={<ObsidianTooltip valueSuffix={verdictsUseShare ? '%' : ''} />} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>
      </div>

      <ChartCard
        chartId="scanner-threats"
        section="scanner"
        eyebrow="THREAT CATEGORIES"
        title={t('adminDashboard.scannerThreatsTitle')}
        periodLabel={periodLabel}
        sampleSize={scanner?.sampleSize}
        hasHiddenSlices={scannerFamilySuppressed || threats.some((x) => x.suppressed)}
        allSuppressed={visibleThreats.length === 0}
      >
        <ul className="grid gap-3 sm:grid-cols-2">
          {visibleThreats.map((item) => (
            <li
              key={item.threatType}
              className="flex items-center justify-between rounded-xl border border-hairline bg-surface-deep px-4 py-3 text-sm"
            >
              <span className="font-mono text-xs text-charcoal">{item.threatType}</span>
              <span className="rounded-full bg-signal/20 px-2.5 py-0.5 font-mono text-xs text-[#ff9399]">
                {threatsUseShare ? `${item.share}%` : `n = ${item.n}`}
              </span>
            </li>
          ))}
        </ul>
      </ChartCard>
    </div>
  )
}
