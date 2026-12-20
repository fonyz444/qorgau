import { describe, expect, it } from 'vitest'
import { sanitizeAuditDiff } from './audit.js'
import { buildAnalyticsCsv, escapeCsvCell } from './csv.js'
import {
  applyComplementarySuppression,
  guardAggregateBucket,
  guardAggregateSeries,
  MIN_K_ANONYMITY,
  stripStatsPii,
} from './privacy.js'

describe('Analytics aggregation & PII stripping (k >= 1 default, optional k-threshold helpers)', () => {
  it('allows live groups from n >= 1 by default and suppresses only empty (n = 0) buckets', () => {
    expect(MIN_K_ANONYMITY).toBe(1)
    const emptyRes = guardAggregateBucket({ key: 'kk', n: 0, avgScore: 0 })
    expect(emptyRes.suppressed).toBe(true)
    expect(emptyRes.n).toBeNull()

    for (const smallN of [1, 2, 4, 5]) {
      const res = guardAggregateBucket({ key: 'kk', n: smallN, avgScore: 22.5 })
      expect(res.suppressed).toBe(false)
      expect(res.n).toBe(smallN)
      expect(res.avgScore).toBe(22.5)
    }
  })

  it('strips forbidden PII keys and still supports explicit minK when requested', () => {
    const rows = guardAggregateSeries(
      [
        { key: 'kk', n: 5, avgScore: 24.1, email: 'leak@test.kz', input_text: 'secret' },
        { key: 'en', n: 3, avgScore: 18.0 },
      ],
      { minK: 5 },
    )
    expect(rows[0]).toEqual({ key: 'kk', n: 5, avgScore: 24.1, suppressed: false })
    expect(rows[0].email).toBeUndefined()
    expect(rows[0].input_text).toBeUndefined()
    expect(rows[1]).toEqual({ key: 'en', n: null, suppressed: true, reason: 'insufficient_data', minK: 5 })
  })

  it('applies complementary suppression across sibling partitions so hidden slices cannot be recovered by subtraction', () => {
    const rawOverview = {
      scanner: {
        totalChecks: 23,
        riskDistribution: [
          { bucket: '0-20', n: 10, uniqueUsers: 8, suppressed: false },
          { bucket: '81-100', n: 10, uniqueUsers: 8, suppressed: false },
          { bucket: '41-60', n: null, uniqueUsers: null, suppressed: true }, // hidden 3 checks!
        ],
        byVerdict: [
          // Complete partition whose sum would reveal total=23 -> 23 - 20 = 3 unless suppressed!
          { verdict: 'safe', n: 11, uniqueUsers: 9, suppressed: false },
          { verdict: 'scam', n: 12, uniqueUsers: 9, suppressed: false },
        ],
        topThreatTypes: [{ threatType: 'bank_impersonation', n: 12, uniqueUsers: 9, suppressed: false }],
      },
      scenarioErrors: {
        topFailed: [
          {
            scenarioId: 'phishing-1',
            n: 20,
            uniqueUsers: 12,
            suppressed: false,
            options: [
              { optionIndex: 0, n: 17, share: 85, suppressed: false },
              { optionIndex: 1, n: null, share: null, suppressed: true }, // hidden 3 -> 20 - 17!
            ],
          },
        ],
      },
    }

    const safe = applyComplementarySuppression(rawOverview)
    // Total is removed and sibling complete partition `byVerdict` converted to shares without absolute counts.
    expect(safe.scanner.totalChecks).toBeNull()
    expect(safe.scanner.complementarySuppression).toBe(true)
    expect(safe.scanner.byVerdict[0].n).toBeNull()
    expect(safe.scanner.byVerdict[0].countsHidden).toBe(true)
    expect(safe.scanner.byVerdict[0].share).toBeCloseTo(47.8, 1)

    // Scenario option breakdown with a hidden option is completely cleared so 20 - 17 cannot be computed.
    expect(safe.scenarioErrors.topFailed[0].options).toEqual([])
    expect(safe.scenarioErrors.topFailed[0].optionsSuppressed).toBe(true)
  })

  it('recursively removes PII fields via stripStatsPii', () => {
    const cleaned = stripStatsPii({
      sampleSize: 12,
      nested: { email: 'a@b.kz', displayName: 'Ivan', inputText: 'hello', safeField: 42 },
    })
    expect(cleaned).toEqual({ sampleSize: 12, nested: { safeField: 42 } })
  })
})

describe('Audit PII sanitization & CSV injection protection', () => {
  it('masks card numbers, IINs, emails, and secret keys in audit diff', () => {
    const sanitized = sanitizeAuditDiff({
      reason: 'User sent card 4400 4301 1234 5678 and IIN 990101300123 to fraud@evil.kz',
      accessToken: 'eyJhbGciOi...',
      nested: { apiKey: 'secret-123' },
    })
    expect(sanitized.reason).toContain('[REDACTED-CARD]')
    expect(sanitized.reason).toContain('[REDACTED-IIN]')
    expect(sanitized.reason).toContain('[REDACTED-EMAIL]')
    expect(sanitized.accessToken).toBe('[REDACTED]')
    expect(sanitized.nested.apiKey).toBe('[REDACTED]')
  })

  it('neutralizes CSV formula injection prefixes (=, +, -, @, tab)', () => {
    expect(escapeCsvCell('=CMD("calc")')).toBe(`"'=CMD(""calc"")"`)
    expect(escapeCsvCell('+1+2')).toBe("'+1+2")
    expect(escapeCsvCell('-2+3')).toBe("'-2+3")
    expect(escapeCsvCell('@SUM(A1:A5)')).toBe("'@SUM(A1:A5)")
    expect(escapeCsvCell('\t=HYPERLINK("http://evil")')).toBe(`"'\t=HYPERLINK(""http://evil"")"`)
    expect(escapeCsvCell('safe text')).toBe('safe text')
  })

  it('builds UTF-8 BOM CSV with empty slices marked no_data and zero PII', () => {
    const csv = buildAnalyticsCsv({
      section: 'funnel',
      filters: { period: '30d', locale: 'all', simulationId: 'all' },
      data: {
        funnel: {
          stages: [
            { stage: 'registered', n: 2, rate: 100, suppressed: false },
            { stage: 'completed_all', n: null, rate: null, suppressed: true },
          ],
        },
      },
    })
    expect(csv.startsWith('\uFEFF')).toBe(true)
    expect(csv).toContain('funnel,conversion_rate,registered,2,100,%,ok,30d,all,all')
    expect(csv).toContain('funnel,conversion_rate,completed_all,,no_data,%,no_data,30d,all,all')
  })
})
