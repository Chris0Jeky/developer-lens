import { expect, it } from 'vitest'
import { runAlertStudy } from './studyMethodTrialAlerts.js'

it('covers the pinned fixture and all 16 method/flag/evidence controls', async () => {
  const result = await runAlertStudy()
  expect(result.fixture).toEqual({ weeks: 312, alerts: 43, unsupported: 0 })
  expect(result.rows).toHaveLength(16)
  expect(new Set(result.rows.map(({ method, alert, reading, threshold }) =>
    [method, alert, reading, threshold].join(':'))).size).toBe(16)
  for (const row of result.rows) {
    expect(row.expected).toBe(!row.alert || (row.reading && row.threshold))
    if (row.expected) {
      expect(row.transport).toBe(true)
      expect(row.runtime).toBe(true)
    }
  }
  expect(result.rows.filter(row => !row.expected)).toHaveLength(6)
})
