import { expect, it } from 'vitest'
import { analyzeDataset } from '../../server/analytics'
import { createDemoDataset } from '../../server/demo'
import { dialPart, dialPoint, monthMarks, readWeeks, ridgeLine } from './systemWeeks'

it.each(['6m', '12m'] as const)('gives every week of %s days that add up to its total', (range) => {
  const data = analyzeDataset(createDemoDataset(range))
  const { weeks } = readWeeks(data)
  expect(weeks).toHaveLength(data.weekly.length)
  for (const week of weeks) {
    expect(week.days).toHaveLength(7)
    expect(week.days.reduce((sum, day) => sum + (day?.signals ?? 0), 0)).toBe(week.total)
    expect(week.days.filter((day) => day && day.signals > 0)).toHaveLength(week.activeDays)
  }
  // Every day of the window has a place, and a day outside it has none, which is not a quiet day.
  expect(weeks.flatMap(({ days }) => days.filter((day) => day !== undefined))).toHaveLength(data.activity.length)
})

it('says what a day was made of, and what GitHub only counted', () => {
  const data = analyzeDataset(createDemoDataset('6m'))
  const day = { date: '2026-01-05', contributions: 6, commits: 2, pullRequests: 1, reviews: 0, issues: 0, localCommits: 1 }
  const quiet = { ...day, date: '2026-01-06', contributions: 0, commits: 0, pullRequests: 0, localCommits: 0 }
  const { weeks } = readWeeks({ ...data, activity: [day, quiet], weekly: [{ ...data.weekly[0], week: '2026-01-05' }] })
  expect(weeks[0].days[0]).toEqual({
    date: '2026-01-05', signals: 7, level: 5, mix: ['2 commits', '1 local-only commit', '1 pull request', '3 without detail'],
  })
  expect(weeks[0].days[1]).toMatchObject({ level: 0, mix: [], signals: 0 })
  expect(weeks[0].days[2]).toBeUndefined()
})

it('orders repositories by weight, and draws none when one has no weekly numbers', () => {
  const data = analyzeDataset(createDemoDataset('6m'))
  const { repositories = [] } = readWeeks(data)
  expect(repositories).toHaveLength(data.repositories.length)
  expect(repositories.map(({ total }) => total)).toEqual(repositories.map(({ total }) => total).sort((a, b) => b - a))
  expect(new Set(repositories.slice(0, 10).map(({ tone }) => tone)).size).toBe(Math.min(10, repositories.length))

  const [first, ...rest] = data.repositories
  expect(readWeeks({ ...data, repositories: [{ ...first, weeklyAttention: undefined }, ...rest] }).repositories).toBeUndefined()
})

it('draws a ridge through the exact weights and never above them', () => {
  expect(ridgeLine([0, 10, 5], 10)).toBe('M0,100L0.5,100C1,100 1,0 1.5,0C2,0 2,50 2.5,50L3,50')
})

it('names a month where it starts, unless the first is too short for its name', () => {
  const from = (start: string, count: number) =>
    Array.from({ length: count }, (_, index) => ({
      week: new Date(Date.parse(start) + index * 7 * 86_400_000).toISOString().slice(0, 10),
    }))
  expect(monthMarks(from('2026-01-05', 9))).toEqual([
    { week: 0, label: 'Jan' }, { week: 4, label: 'Feb' }, { week: 8, label: 'Mar' },
  ])
  expect(monthMarks(from('2026-01-26', 6))[0]).toEqual({ week: 1, label: 'Feb' })
})

it('keeps the UTC marks through year rollover, September, and an empty window', () => {
  expect(monthMarks([])).toEqual([])
  // The two offset timestamps fall in the preceding month in UTC.
  const weeks = [
    '2025-09-01T00:15:00+01:00', '2025-09-01', '2025-09-08',
    '2025-12-22', '2025-12-29', '2026-01-01T00:15:00+01:00', '2026-01-05',
  ].map(week => ({ week }))
  expect(monthMarks(weeks)).toEqual([
    { week: 1, label: 'Sep' }, { week: 3, label: 'Dec' }, { week: 6, label: 'Jan' },
  ])
})

it('finds on the dial the same part of the way round that it drew there', () => {
  for (const part of [0.01, 0.2, 0.5, 0.77, 0.99]) {
    const [x, y] = dialPoint(part, 80).split(',').map(Number)
    expect(dialPart(x, y)).toBeCloseTo(part, 3)
  }
  // Straight up is the opening between the last day and the first.
  expect(dialPart(0.001, -1)).toBe(0)
  expect(dialPart(-0.001, -1)).toBe(1)
})
