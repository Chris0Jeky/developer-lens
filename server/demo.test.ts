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

  it('hands the year from the early projects to the recent ones', () => {
    for (let offset = 0; offset < 366; offset += 5) {
      const raw = createDemoDataset('12m', addDays(new Date('2026-12-23T09:00:00Z'), offset))
      const quarter = (Date.parse(raw.to) - Date.parse(raw.from)) / 4
      const commitsIn = (name: string, index: number) =>
        raw.commits.filter(
          ({ repository, occurredAt }) =>
            repository === `local/${name}` &&
            Math.min(3, Math.floor((Date.parse(occurredAt) - Date.parse(raw.from)) / quarter)) === index,
        ).length
      expect(commitsIn('signal-garden', 0), `${raw.to} early lead`).toBeGreaterThan(commitsIn('prism-core', 0))
      expect(commitsIn('prism-core', 3), `${raw.to} late lead`).toBeGreaterThan(commitsIn('signal-garden', 3))
      expect(commitsIn('relay-api', 0) + commitsIn('relay-api', 1), `${raw.to} newcomer`).toBe(0)
      expect(commitsIn('relay-api', 3), `${raw.to} newcomer`).toBeGreaterThan(0)
    }
  })
})
