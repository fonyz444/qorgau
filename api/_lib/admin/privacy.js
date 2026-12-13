export const MIN_K_ANONYMITY = 5

const FORBIDDEN_PII_KEYS = new Set([
  'email',
  'display_name',
  'displayName',
  'input_text',
  'inputText',
  'turns',
  'user_id',
  'userId',
  'phone',
  'ip',
])

/**
 * Returns true when a group count falls below k-anonymity threshold (k >= 5).
 */
export function isBelowKThreshold(n, minK = MIN_K_ANONYMITY) {
  return typeof n !== 'number' || !Number.isFinite(n) || n < minK
}

/**
 * Enforces k >= 5 on a single aggregate bucket without leaking exact counts < k.
 * Non-metric label fields in `preserveKeys` remain visible; all metrics become null.
 */
export function guardAggregateBucket(
  bucket,
  { countKey = 'n', preserveKeys = ['key', 'label', 'id', 'bucket', 'type', 'personaId', 'sign', 'stage'], minK = MIN_K_ANONYMITY } = {},
) {
  if (!bucket || typeof bucket !== 'object') {
    return { suppressed: true, reason: 'insufficient_data', minK, [countKey]: null }
  }

  const rawCount = Number(bucket[countKey])
  if (isBelowKThreshold(rawCount, minK)) {
    const safe = {}
    for (const key of preserveKeys) {
      if (bucket[key] !== undefined && !FORBIDDEN_PII_KEYS.has(key)) {
        safe[key] = bucket[key]
      }
    }
    return {
      ...safe,
      [countKey]: null,
      suppressed: true,
      reason: 'insufficient_data',
      minK,
    }
  }

  const clean = {}
  for (const [k, v] of Object.entries(bucket)) {
    if (!FORBIDDEN_PII_KEYS.has(k)) {
      clean[k] = v
    }
  }

  return {
    ...clean,
    [countKey]: rawCount,
    suppressed: false,
  }
}

/**
 * Enforces k >= 5 across an array of aggregate buckets.
 */
export function guardAggregateSeries(rows, options = {}) {
  if (!Array.isArray(rows)) return []
  return rows.map((row) => guardAggregateBucket(row, options))
}

/**
 * Defense-in-depth recursive check that strips any accidentally included PII keys from stats payloads.
 */
export function stripStatsPii(value) {
  if (value === null || value === undefined || typeof value !== 'object') return value
  if (Array.isArray(value)) return value.map((item) => stripStatsPii(item))
  const out = {}
  for (const [k, v] of Object.entries(value)) {
    if (FORBIDDEN_PII_KEYS.has(k)) continue
    out[k] = stripStatsPii(v)
  }
  return out
}

// ---------------------------------------------------------------------------
// Complementary suppression (anti-differencing)
// ---------------------------------------------------------------------------
// k >= 5 per slice is not enough on its own: if a breakdown has a hidden slice and the
// total of that breakdown can be recovered anywhere (its own total, or another COMPLETE
// breakdown of the same population), hidden = total - sum(visible). These helpers remove
// every recoverable total whenever a sibling breakdown contains a suppressed slice.

export function partitionHasHidden(rows) {
  return Array.isArray(rows) && rows.some((r) => r?.suppressed === true)
}

/** Removes absolute counts from rows (keeps rates/averages). */
export function stripCounts(rows) {
  if (!Array.isArray(rows)) return rows
  return rows.map((r) => (r?.suppressed ? r : { ...r, n: null, uniqueUsers: null, countsHidden: true }))
}

/**
 * Converts a COMPLETE partition (no hidden slices) to shares of its own sum and drops counts.
 * Shares of a complete partition do not reveal the absolute total.
 */
export function toSharesWithoutCounts(rows) {
  if (!Array.isArray(rows)) return rows
  const sum = rows.reduce((acc, r) => acc + (typeof r?.n === 'number' && !r.suppressed ? r.n : 0), 0)
  return rows.map((r) => {
    if (r?.suppressed) return r
    const share = sum > 0 && typeof r.n === 'number' ? Math.round((r.n * 1000) / sum) / 10 : null
    return { ...r, share, n: null, uniqueUsers: null, countsHidden: true }
  })
}

/**
 * Protects a family of partitions that all split the SAME population.
 * If any partition has a hidden slice: complete partitions lose counts (shares only),
 * partitions with hidden slices keep visible counts (their total is no longer recoverable),
 * and family-level totals are removed.
 */
export function protectPartitionFamily(obj, partitionKeys, totalKeys = []) {
  if (!obj || typeof obj !== 'object') return obj
  const anyHidden = partitionKeys.some((k) => partitionHasHidden(obj[k]))
  if (!anyHidden) return obj

  const out = { ...obj }
  for (const k of partitionKeys) {
    if (Array.isArray(obj[k]) && !partitionHasHidden(obj[k])) {
      out[k] = toSharesWithoutCounts(obj[k])
    }
  }
  for (const t of totalKeys) {
    if (t in out) out[t] = null
  }
  out.complementarySuppression = true
  return out
}

/**
 * Applies cross-metric complementary suppression to the full overview payload.
 * All /api/admin/stats/* endpoints and the CSV export derive from this protected payload,
 * so slices can never be combined across endpoints to recover a hidden count.
 */
export function applyComplementarySuppression(payload) {
  if (!payload || typeof payload !== 'object') return payload
  const out = { ...payload }

  // 1. Scanner: riskDistribution, byVerdict and topThreatTypes each partition ALL checks.
  if (out.scanner) {
    out.scanner = protectPartitionFamily(out.scanner, ['riskDistribution', 'byVerdict', 'topThreatTypes'], ['totalChecks'])
  }

  // 2. AI calls: byPersona partitions completed sessions (n * failRate => scammed per persona);
  //    bySurrenderTurn and byLeakType partition scammed sessions. One family.
  let aiFamilyHidden = false
  if (out.aiCalls) {
    aiFamilyHidden = ['byPersona', 'bySurrenderTurn', 'byLeakType'].some((k) => partitionHasHidden(out.aiCalls[k]))
    out.aiCalls = protectPartitionFamily(out.aiCalls, ['byPersona', 'bySurrenderTurn', 'byLeakType'])
  }

  // 3. Attempts family: scores.byType (excluding ai-call) and skillByAttempt both partition live attempts.
  const scoreRows = Array.isArray(out.scores?.byType) ? out.scores.byType : null
  const skillRows = Array.isArray(out.skillRetention?.skillByAttempt) ? out.skillRetention.skillByAttempt : null
  if (scoreRows || skillRows) {
    const simScoreRows = (scoreRows ?? []).filter((r) => r.type !== 'ai-call')
    const attemptsHidden = partitionHasHidden(simScoreRows) || partitionHasHidden(skillRows)

    if (scoreRows) {
      const simComplete = !partitionHasHidden(simScoreRows)
      out.scores = {
        ...out.scores,
        byType: scoreRows.map((r) => {
          if (r.suppressed) return r
          // ai-call row equals the total of the AI-call family.
          if (r.type === 'ai-call') {
            return aiFamilyHidden ? { ...r, n: null, uniqueUsers: null, countsHidden: true } : r
          }
          return attemptsHidden && simComplete ? { ...r, n: null, uniqueUsers: null, countsHidden: true } : r
        }),
      }
      if (attemptsHidden || aiFamilyHidden || partitionHasHidden(scoreRows)) {
        out.scores.complementarySuppression = true
      }
    }

    if (skillRows && attemptsHidden && !partitionHasHidden(skillRows)) {
      out.skillRetention = { ...out.skillRetention, skillByAttempt: stripCounts(skillRows) }
    }
  }

  // 4. Scenario option breakdowns partition the scenario's answers; scenario n is visible.
  //    If any option is hidden, drop the whole option breakdown for that scenario.
  if (Array.isArray(out.scenarioErrors?.topFailed)) {
    out.scenarioErrors = {
      ...out.scenarioErrors,
      topFailed: out.scenarioErrors.topFailed.map((sc) => {
        if (sc.suppressed || !Array.isArray(sc.options)) return sc
        return partitionHasHidden(sc.options) ? { ...sc, options: [], optionsSuppressed: true } : sc
      }),
    }
  }

  return out
}
