import { addDays } from 'date-fns'
import { describe, expect, it } from 'vitest'
import { analyzeDataset } from './analytics.js'
import { createDemoDataset } from './demo.js'

describe('synthetic demo dataset', () => {
  it.each(['6m', '12m'] as const)('spreads every kind of event across the whole %s window', (range) => {
    const raw = createDemoDataset(range, new Date('2026-12-23T09:00:00Z'))
    const midpoint = (Date.parse(raw.from) + Date.parse(raw.to)) / 2
    for (const [kind, dates] of Object.entries({
      commits: raw.commits.map((commit) => commit.occurredAt),
      pullRequests: raw.pullRequests.map((pullRequest) => pullRequest.createdAt),
      reviews: raw.reviews.map((review) => review.occurredAt),
      issues: raw.issues.map((issue) => issue.occurredAt),
    })) {
      const late = dates.filter((date) => Date.parse(date) >= midpoint).length / dates.length
      expect(late, `${kind} in the second half`).toBeGreaterThan(0.35)
      expect(late, `${kind} in the second half`).toBeLessThan(0.65)
    }
  })

  it('ends on the declared local date and accounts for every plotted engagement across DST', () => {
    const previousZone = process.env.TZ
    try {
      process.env.TZ = 'Europe/London'
      // Verify that the runner really exercises the extra autumn hour.
      expect(new Date('2026-06-27T12:00:00Z').getTimezoneOffset()).toBe(-60)
      expect(new Date('2026-12-27T12:00:00Z').getTimezoneOffset()).toBe(0)
      for (const range of ['6m', '12m'] as const) for (const end of ['2026-12-27', '2026-06-28']) {
        const raw = createDemoDataset(range, new Date(end + 'T12:00:00Z'))
        const dates = raw.contributionCalendar.map(day => day.date)
        const start = raw.from.slice(0, 10)
        const expectedDays = (Date.parse(end) - Date.parse(start)) / 86_400_000 + 1
        const label = `${range} ending ${end}`
        expect([dates[0], dates.at(-1), dates.length, new Set(dates).size], label).toEqual(
          [start, end, expectedDays, expectedDays])
        const view = analyzeDataset(raw)
        expect(view.repositories, label).toHaveLength(8)
        for (const repo of view.repositories) {
          expect(repo.weeklyAttention!.reduce((a, b) => a + b, 0), label).toBe(repo.engagement)
        }
      }
    } finally {
      if (previousZone === undefined) delete process.env.TZ
      else process.env.TZ = previousZone
    }
  })

  // The showcase is rebuilt on whatever day a change merges, so the story must not depend on it.
  // Every fifth day of a year reaches each weekday in each season.
  it.each(['6m', '12m'] as const)('shows rising and receding projects and a hypothesis on every publication day (%s)', (range) => {
    for (let offset = 0; offset < 366; offset += 5) {
      const now = addDays(new Date('2026-12-23T09:00:00Z'), offset)
      const dashboard = analyzeDataset(createDemoDataset(range, now))
      const transition = dashboard.signals.find((signal) => signal.id === 'portfolio-transition')
      const day = now.toISOString()
      expect(Number(transition?.value), `${day} rising`).toBeGreaterThan(0)
      expect(transition?.context, `${day} receding`).toMatch(/ [1-9]\d* receding$/)
      expect(dashboard.repositories, `${day} repositories`).toHaveLength(8)
      expect(dashboard.insights.map((insight) => insight.id), day).toContain(
        'sustained-stewardship-hypothesis',
      )
    }
  })
})
