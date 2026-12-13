const FORMULA_PREFIX_PATTERN = /^[\t\r\n]*[=+\-@]/

/**
 * Escapes a single CSV cell with strict formula-injection neutralization
 * (prefixes leading =, +, -, @, tab, CR with a single quote) and RFC 4180 quoting.
 */
export function escapeCsvCell(value) {
  if (value === null || value === undefined) return ''
  let str = String(value)
  if (FORMULA_PREFIX_PATTERN.test(str)) {
    str = `'${str}`
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`
  }
  return str
}

export function formatCsvRow(cells) {
  return cells.map((cell) => escapeCsvCell(cell)).join(',')
}

/**
 * Converts already-aggregated, k-anonymized (k >= 5) analytics data into a UTF-8 BOM CSV string.
 * Privacy rule: NEVER outputs aggregate totals alongside suppressed slices (prevents differencing attacks)
 * and NEVER includes PII (emails, names, user IDs, raw text).
 */
export function buildAnalyticsCsv({ section = 'all', filters, data }) {
  const rows = [
    formatCsvRow(['section', 'metric', 'segment', 'n', 'value', 'unit', 'status', 'period', 'locale', 'simulation']),
  ]

  const periodLabel =
    filters.period === 'custom' && filters.from && filters.to
      ? `${filters.from.slice(0, 10)}..${filters.to.slice(0, 10)}`
      : filters.period
  const loc = filters.locale || 'all'
  const sim = filters.simulationId || 'all'

  const pushRow = (sec, metric, segment, n, value, unit, suppressed) => {
    rows.push(
      formatCsvRow([
        sec,
        metric,
        segment,
        suppressed ? '' : n ?? '',
        suppressed ? 'insufficient_data' : value ?? '',
        unit,
        suppressed ? 'suppressed_k_lt_5' : 'ok',
        periodLabel,
        loc,
        sim,
      ]),
    )
  }

  const include = (name) => section === 'all' || section === name

  if (include('funnel') && data?.funnel?.stages) {
    for (const st of data.funnel.stages) {
      pushRow('funnel', 'conversion_rate', st.stage, st.n, st.rate, '%', Boolean(st.suppressed))
    }
  }

  if (include('scores') && data?.scores?.byType) {
    for (const item of data.scores.byType) {
      pushRow('scores', 'avg_score_0_30', item.type, item.uniqueUsers, item.avgScore, 'pts', Boolean(item.suppressed))
      pushRow('scores', 'median_score_0_30', item.type, item.uniqueUsers, item.medianScore, 'pts', Boolean(item.suppressed))
    }
  }

  if (include('scenario_errors') && data?.scenarioErrors?.topFailed) {
    for (const sc of data.scenarioErrors.topFailed) {
      pushRow(
        'scenario_errors',
        'error_rate',
        `${sc.simulationId}:${sc.scenarioId}`,
        sc.uniqueUsers,
        sc.errorRate,
        '%',
        Boolean(sc.suppressed),
      )
    }
  }

  if (include('missed_signs') && data?.missedSigns?.signs) {
    for (const s of data.missedSigns.signs) {
      pushRow('missed_signs', 'miss_rate', s.sign, s.uniqueUsers, s.missRate, '%', Boolean(s.suppressed))
    }
  }

  if (include('ai_calls') && data?.aiCalls) {
    for (const p of data.aiCalls.byPersona ?? []) {
      pushRow('ai_calls', 'fail_rate_by_persona', p.personaId, p.uniqueUsers, p.failRate, '%', Boolean(p.suppressed))
    }
    for (const t of data.aiCalls.bySurrenderTurn ?? []) {
      const useShare = Boolean(t.countsHidden)
      pushRow(
        'ai_calls',
        useShare ? 'surrender_turn_share' : 'surrender_turn',
        `turn_${t.turn}`,
        t.uniqueUsers,
        useShare ? t.share : t.n,
        useShare ? '%' : 'sessions',
        Boolean(t.suppressed),
      )
    }
    for (const l of data.aiCalls.byLeakType ?? []) {
      const useShare = Boolean(l.countsHidden)
      pushRow(
        'ai_calls',
        useShare ? 'leak_type_share' : 'leak_type',
        l.leakType,
        l.uniqueUsers,
        useShare ? l.share : l.n,
        useShare ? '%' : 'sessions',
        Boolean(l.suppressed),
      )
    }
  }

  if (include('scanner') && data?.scanner) {
    for (const b of data.scanner.riskDistribution ?? []) {
      const useShare = Boolean(b.countsHidden)
      pushRow(
        'scanner',
        useShare ? 'risk_bucket_share' : 'risk_bucket',
        b.bucket,
        b.uniqueUsers,
        useShare ? b.share : b.n,
        useShare ? '%' : 'checks',
        Boolean(b.suppressed),
      )
    }
    for (const v of data.scanner.byVerdict ?? []) {
      const useShare = Boolean(v.countsHidden)
      pushRow(
        'scanner',
        useShare ? 'verdict_share' : 'verdict',
        v.verdict,
        v.uniqueUsers,
        useShare ? v.share : v.n,
        useShare ? '%' : 'checks',
        Boolean(v.suppressed),
      )
    }
    for (const t of data.scanner.topThreatTypes ?? []) {
      const useShare = Boolean(t.countsHidden)
      pushRow(
        'scanner',
        useShare ? 'threat_type_share' : 'threat_type',
        t.threatType,
        t.uniqueUsers,
        useShare ? t.share : t.n,
        useShare ? '%' : 'checks',
        Boolean(t.suppressed),
      )
    }
  }

  if (include('skill_retention') && data?.skillRetention) {
    for (const s of data.skillRetention.skillByAttempt ?? []) {
      pushRow(
        'skill_retention',
        'avg_score_by_attempt',
        `attempt_${s.label}`,
        s.uniqueUsers,
        s.avgScore,
        'pts',
        Boolean(s.suppressed),
      )
    }
    const f5 = data.skillRetention.firstVsFifth
    if (f5) {
      pushRow('skill_retention', 'first_vs_fifth_delta', 'attempt_1_to_5', f5.uniqueUsers, f5.delta, 'pts', Boolean(f5.suppressed))
    }
    const ret = data.skillRetention.retention
    if (ret?.d1) {
      pushRow('skill_retention', 'retention_d1', 'd1', ret.d1.cohortSize, ret.d1.rate, '%', Boolean(ret.d1.suppressed))
    }
    if (ret?.d7) {
      pushRow('skill_retention', 'retention_d7', 'd7', ret.d7.cohortSize, ret.d7.rate, '%', Boolean(ret.d7.suppressed))
    }
  }

  // UTF-8 BOM ensures Excel opens Cyrillic & Kazakh characters cleanly.
  return `\uFEFF${rows.join('\r\n')}\r\n`
}
